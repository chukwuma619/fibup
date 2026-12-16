import {
  NO_STORE_HEADERS,
  errorResponse,
  previewQuote,
  readJsonObject,
} from "@/lib/orders-api"

export const dynamic = "force-dynamic"

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonObject(request)
    const result = await previewQuote({
      product: String(body.product ?? ""),
      network: String(body.network ?? ""),
      recipient: String(body.recipient ?? ""),
      variationCode:
        typeof body.variationCode === "string" ? body.variationCode : undefined,
      amount: Number(body.amount),
      currency: String(body.currency ?? ""),
    })
    return Response.json(result, { headers: NO_STORE_HEADERS })
  } catch (error) {
    return errorResponse(error)
  }
}
