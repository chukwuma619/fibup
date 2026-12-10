import { errorResponse, previewQuote } from "@/lib/orders-api"

export const dynamic = "force-dynamic"

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as Record<string, unknown>
    const result = await previewQuote({
      product: String(body.product ?? ""),
      network: String(body.network ?? ""),
      recipient: String(body.recipient ?? ""),
      variationCode:
        typeof body.variationCode === "string" ? body.variationCode : undefined,
      amount: Number(body.amount),
      currency: String(body.currency ?? ""),
    })
    return Response.json(result)
  } catch (error) {
    return errorResponse(error)
  }
}
