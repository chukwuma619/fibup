import { readOrderAuthorized } from "@workspace/db/web"

import { getOrderEventHub } from "@/lib/order-stream"
import { createOrderStreamResponse } from "@/lib/order-stream-response"
import { extractAccessToken } from "@/lib/orders-api"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await context.params
  const session = await getServerSession()
  const capabilityToken = extractAccessToken(request)
  const initial = await readOrderAuthorized(id, {
    capabilityToken,
    userId: session?.user.id,
  })
  if (initial === null) {
    return Response.json({ error: "Order not found" }, { status: 404 })
  }

  return createOrderStreamResponse({
    initial,
    request,
    hub: getOrderEventHub(),
  })
}
