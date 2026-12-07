import { isNetwork, type Network } from "@workspace/providers"

import { errorResponse } from "@/lib/orders-api"
import { verifyRecipientSandbox } from "@/lib/verify-sandbox"

export const dynamic = "force-dynamic"

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as Record<string, unknown>
    const product = body.product === "tv" ? "tv" : "electricity"
    const rawNetwork = String(body.network ?? "")
    if (!isNetwork(rawNetwork)) {
      return Response.json({ error: "Unsupported operator" }, { status: 400 })
    }
    const result = await verifyRecipientSandbox({
      product,
      network: rawNetwork as Network,
      recipient: String(body.recipient ?? ""),
      variationCode:
        typeof body.variationCode === "string" ? body.variationCode : undefined,
    })
    return Response.json(result)
  } catch (error) {
    return errorResponse(error)
  }
}
