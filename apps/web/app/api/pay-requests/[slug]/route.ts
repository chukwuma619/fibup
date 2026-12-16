import { getPayRequestBySlug } from "@workspace/db/web"

import { NO_STORE_HEADERS, errorResponse } from "@/lib/orders-api"
import {
  serializePayRequest,
  serializePayRequestOrderSummary,
} from "@/lib/serialize"

export const dynamic = "force-dynamic"

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
): Promise<Response> {
  try {
    const { slug } = await context.params
    const found = await getPayRequestBySlug(slug)
    if (found === null) {
      return Response.json(
        { error: "Pay request not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      )
    }
    return Response.json(
      {
        payRequest: serializePayRequest(found.request),
        latestOrder: found.latestOrder
          ? serializePayRequestOrderSummary(found.latestOrder)
          : null,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    return errorResponse(error)
  }
}
