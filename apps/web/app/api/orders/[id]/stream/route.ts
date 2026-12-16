import { readOrderAuthorized } from "@workspace/db/web"

import { getOrderEventHub } from "@/lib/order-stream"
import { createOrderStreamResponse } from "@/lib/order-stream-response"
import {
  NO_STORE_HEADERS,
  errorResponse,
  extractAccessToken,
} from "@/lib/orders-api"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const { id } = await context.params
    const hub = getOrderEventHub()
    const wasHealthy = hub.getHealth() === "healthy"
    const session = await getServerSession()
    const capabilityToken = extractAccessToken(request)
    const initial = await readOrderAuthorized(id, {
      capabilityToken,
      userId: session?.user.id,
    })
    if (initial === null) {
      return Response.json(
        { error: "Order not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      )
    }

    const response = createOrderStreamResponse({
      initial,
      request,
      hub,
    })
    if (!wasHealthy) {
      hub.scheduleConnectCatchUp(initial.id)
    }
    return response
  } catch (error) {
    return errorResponse(error)
  }
}
