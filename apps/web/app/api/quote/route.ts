import {
  errorResponse,
  parseQuoteOrderInput,
  previewQuote,
} from "@/lib/orders-api"

export const dynamic = "force-dynamic"

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as Record<string, unknown>
    const result = await previewQuote(parseQuoteOrderInput(body))
    return Response.json(result)
  } catch (error) {
    return errorResponse(error)
  }
}
