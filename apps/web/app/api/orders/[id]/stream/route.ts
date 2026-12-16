import { readOrderAuthorized } from "@workspace/db/web"

import { getOrderEventHub } from "@/lib/order-stream"
import { extractAccessToken } from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

const TERMINAL_STATUSES = new Set(["delivered", "refunded", "expired"])

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await context.params
  const session = await getServerSession()
  const capabilityToken = extractAccessToken(request)
  const initial = await readOrderAuthorized(id, {
    capabilityToken,
    userId: session?.user.id,
  })
  if (initial === null) {
    return Response.json({ error: "Order not found" }, { status: 404 })
  }

  const encoder = new TextEncoder()
  const hub = getOrderEventHub()
  let cleanup = () => {}

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false
      let lastStamp = ""

      const closeStream = () => {
        if (closed) return
        closed = true
        cleanup()
        try {
          controller.close()
        } catch {
          // Stream may already be closed by peer abort.
        }
      }

      const enqueueSafe = (chunk: string): boolean => {
        if (closed) return false
        try {
          controller.enqueue(encoder.encode(chunk))
          return true
        } catch {
          closeStream()
          return false
        }
      }

      const pushOrder = (
        payload: ReturnType<typeof serializeOrder>
      ): boolean => {
        if (closed) return true
        const stamp = `${payload.status}:${payload.fiberStatus ?? ""}:${payload.providerStatus}:${payload.demoPayStatus}:${payload.demoDryRunFeeShannons ?? ""}:${payload.updatedAt}`
        if (stamp === lastStamp) {
          return TERMINAL_STATUSES.has(payload.status)
        }
        lastStamp = stamp
        if (
          !enqueueSafe(`event: order\ndata: ${JSON.stringify(payload)}\n\n`)
        ) {
          return true
        }
        if (TERMINAL_STATUSES.has(payload.status)) {
          closeStream()
          return true
        }
        return false
      }

      const initialSerialized = serializeOrder(initial)
      if (pushOrder(initialSerialized)) {
        return
      }

      const refresh = async () => {
        if (closed) return
        try {
          const latest = await readOrderAuthorized(id, {
            capabilityToken,
            userId: session?.user.id,
          })
          if (latest !== null) {
            pushOrder(serializeOrder(latest))
          }
        } catch {
          // Ignore transient DB read blips; keepalive/next refresh recovers.
        }
      }

      const unsubHub = hub.subscribe(id, () => {
        void refresh()
      })
      const pollTimer = setInterval(() => {
        void refresh()
      }, 4_000)
      const pingTimer = setInterval(() => {
        if (!closed) {
          enqueueSafe(": keepalive\n\n")
        }
      }, 15_000)

      cleanup = () => {
        unsubHub()
        clearInterval(pollTimer)
        clearInterval(pingTimer)
      }

      request.signal.addEventListener("abort", closeStream, { once: true })
    },
    cancel() {
      cleanup()
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}
