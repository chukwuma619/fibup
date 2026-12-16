import { readOrderAuthorized } from "@workspace/db/web"

import {
  NO_STORE_HEADERS,
  errorResponse,
  extractAccessToken,
} from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const { id } = await context.params
    const session = await getServerSession()
    const capabilityToken = extractAccessToken(request)
    const order = await readOrderAuthorized(id, {
      capabilityToken,
      userId: session?.user.id,
    })
    if (order === null) {
      return Response.json(
        { error: "Order not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      )
    }
    return Response.json(
      { order: serializeOrder(order) },
      { headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    return errorResponse(error)
  }
}
