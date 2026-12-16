import type { PublicOrder } from "@workspace/db/web"

import type { OrderEventHub } from "@/lib/order-stream"
import { serializeOrder } from "@/lib/serialize"

const TERMINAL_STATUSES = new Set(["delivered", "refunded", "expired"])
const DEFAULT_KEEPALIVE_MS = 15_000

function isStreamTerminal(payload: {
  status: string
  providerStatus: string
}): boolean {
  return (
    TERMINAL_STATUSES.has(payload.status) ||
    (payload.status === "reconciling" && payload.providerStatus === "failed")
  )
}

export function createOrderStreamResponse(options: {
  initial: PublicOrder
  request: Request
  hub: Pick<OrderEventHub, "subscribeOrder">
  keepaliveMs?: number
}): Response {
  const encoder = new TextEncoder()
  const keepaliveMs = options.keepaliveMs ?? DEFAULT_KEEPALIVE_MS
  let closed = false
  let cleanup = () => {}

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let lastStamp = ""

      const closeStream = () => {
        if (closed) return
        closed = true
        cleanup()
        try {
          controller.close()
        } catch {
          // Stream may already be closed by peer abort or cancel.
        }
      }

      const pushOrder = (
        payload: ReturnType<typeof serializeOrder>
      ): boolean => {
        if (closed) return true
        const stamp = `${payload.status}:${payload.fiberStatus ?? ""}:${payload.providerStatus}:${payload.demoPayStatus}:${payload.demoDryRunFeeShannons ?? ""}:${payload.updatedAt}`
        if (stamp === lastStamp) {
          return isStreamTerminal(payload)
        }
        lastStamp = stamp
        try {
          controller.enqueue(
            encoder.encode(`event: order\ndata: ${JSON.stringify(payload)}\n\n`)
          )
        } catch {
          closeStream()
          return true
        }
        if (isStreamTerminal(payload)) {
          closeStream()
          return true
        }
        return false
      }

      const initialSerialized = serializeOrder(options.initial)
      if (pushOrder(initialSerialized)) {
        return
      }

      if (options.request.signal.aborted) {
        closeStream()
        return
      }

      const unsubHub = options.hub.subscribeOrder(
        options.initial.id,
        (latest) => {
          pushOrder(serializeOrder(latest))
        }
      )

      const pingTimer = setInterval(() => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"))
        } catch {
          closeStream()
        }
      }, keepaliveMs)

      const onAbort = () => {
        closeStream()
      }

      cleanup = () => {
        unsubHub()
        clearInterval(pingTimer)
        options.request.signal.removeEventListener("abort", onAbort)
      }

      options.request.signal.addEventListener("abort", onAbort, { once: true })
    },
    cancel() {
      if (closed) return
      closed = true
      cleanup()
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  })
}
