import {
  NO_STORE_HEADERS,
  errorResponse,
  parseQuoteOrderInput,
  previewQuote,
  readJsonObject,
} from "@/lib/orders-api"

export const dynamic = "force-dynamic"

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonObject(request)
    const result = await previewQuote(parseQuoteOrderInput(body))
    return Response.json(result, { headers: NO_STORE_HEADERS })
  } catch (error) {
    return errorResponse(error)
  }
}
