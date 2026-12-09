import { readOrder } from "@workspace/db/web"

import { extractAccessToken } from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"

export const dynamic = "force-dynamic"

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await context.params
  const token = extractAccessToken(request)
  if (token === null) {
    return Response.json(
      { error: "Authorization: Bearer <accessToken> required" },
      { status: 401 }
    )
  }
  const order = await readOrder(id, token)
  if (order === null) {
    return Response.json({ error: "Order not found" }, { status: 404 })
  }
  const serialized = serializeOrder(order)
  const payload = {
    order: serialized,
    proof:
      serialized.revealedPreimage && serialized.paymentHash
        ? {
            paymentHash: serialized.paymentHash,
            revealedPreimage: serialized.revealedPreimage,
            hashAlgorithm: serialized.hashAlgorithm,
            equation: `${serialized.hashAlgorithm}(revealedPreimage) === paymentHash`,
          }
        : null,
  }

  switch (serialized.status) {
    case "delivered":
      return Response.json(payload, { status: 200 })
    case "refunded":
      return Response.json(payload, { status: 409 })
    case "expired":
      return Response.json(payload, { status: 410 })
    case "reconciling":
      return Response.json(payload, {
        status: serialized.providerStatus === "failed" ? 422 : 202,
      })
    case "purchasing":
    case "settling":
    case "refunding":
      return Response.json(payload, { status: 202 })
    case "awaiting_payment":
      return Response.json(payload, {
        status: serialized.fiberStatus === "Received" ? 202 : 402,
      })
    case "creating_invoice":
      return Response.json(payload, { status: 402 })
    default: {
      const exhaustive: never = serialized.status
      return Response.json(
        { error: `unsupported order status: ${String(exhaustive)}` },
        { status: 500 }
      )
    }
  }
}
