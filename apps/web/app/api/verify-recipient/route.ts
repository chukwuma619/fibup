import { isNetwork, type Network } from "@workspace/providers"

import {
  NO_STORE_HEADERS,
  errorResponse,
  readJsonObject,
} from "@/lib/orders-api"
import { verifyRecipientSandbox } from "@/lib/verify-sandbox"

export const dynamic = "force-dynamic"

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonObject(request)
    if (body.product !== "electricity" && body.product !== "tv") {
      return Response.json(
        { error: "product must be electricity or tv" },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    const product = body.product
    const rawNetwork = String(body.network ?? "")
    if (!isNetwork(rawNetwork)) {
      return Response.json(
        { error: "Unsupported operator" },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    const result = await verifyRecipientSandbox({
      product,
      network: rawNetwork as Network,
      recipient: String(body.recipient ?? ""),
      variationCode:
        typeof body.variationCode === "string" ? body.variationCode : undefined,
      country: typeof body.country === "string" ? body.country : undefined,
    })
    return Response.json(result, { headers: NO_STORE_HEADERS })
  } catch (error) {
    return errorResponse(error)
  }
}
