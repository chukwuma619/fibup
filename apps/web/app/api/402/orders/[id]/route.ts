import { readOrder } from "@workspace/db/web"

import {
  NO_STORE_HEADERS,
  errorResponse,
  extractAccessToken,
} from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"

export const dynamic = "force-dynamic"

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const { id } = await context.params
    const token = extractAccessToken(request)
    if (token === null) {
      return Response.json(
        { error: "Authorization: Bearer <accessToken> required" },
        {
          status: 401,
          headers: {
            ...NO_STORE_HEADERS,
            "WWW-Authenticate": 'Bearer realm="fibup"',
          },
        }
      )
    }
    const order = await readOrder(id, token)
    if (order === null) {
      return Response.json(
        { error: "Order not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      )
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

    const challengeHeaders = new Headers(NO_STORE_HEADERS)
    if (serialized.invoiceAddress !== null) {
      const fiberNetwork = serialized.invoiceAddress
        .toLowerCase()
        .startsWith("fibb")
        ? "mainnet"
        : "testnet"
      challengeHeaders.set("X-Order-Id", serialized.id)
      challengeHeaders.set(
        "WWW-Authenticate",
        `Fiber invoice="${serialized.invoiceAddress}", payment_hash="${serialized.paymentHash ?? ""}", amount_shannons="${serialized.amountShannons}", asset="CKB", network="${fiberNetwork}", expires="${serialized.quoteExpiresAt}", order="${serialized.id}"`
      )
    }

    switch (serialized.status) {
      case "delivered":
        return Response.json(payload, {
          status: 200,
          headers: NO_STORE_HEADERS,
        })
      case "refunded":
        return Response.json(payload, {
          status: 409,
          headers: NO_STORE_HEADERS,
        })
      case "expired":
        return Response.json(payload, {
          status: 410,
          headers: NO_STORE_HEADERS,
        })
      case "reconciling":
        return Response.json(payload, {
          status: serialized.providerStatus === "failed" ? 422 : 202,
          headers: NO_STORE_HEADERS,
        })
      case "purchasing":
      case "settling":
      case "refunding":
        return Response.json(payload, {
          status: 202,
          headers: NO_STORE_HEADERS,
        })
      case "awaiting_payment":
        return Response.json(payload, {
          status: serialized.fiberStatus === "Received" ? 202 : 402,
          headers:
            serialized.fiberStatus === "Received"
              ? NO_STORE_HEADERS
              : challengeHeaders,
        })
      case "creating_invoice":
        return Response.json(payload, {
          status: 402,
          headers: challengeHeaders,
        })
      default: {
        const exhaustive: never = serialized.status
        return Response.json(
          { error: `unsupported order status: ${String(exhaustive)}` },
          { status: 500, headers: NO_STORE_HEADERS }
        )
      }
    }
  } catch (error) {
    return errorResponse(error)
  }
}
