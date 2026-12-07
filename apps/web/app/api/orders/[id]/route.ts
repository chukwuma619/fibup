import { readOrderAuthorized } from "@workspace/db/web"

import { extractAccessToken } from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await context.params
  const session = await getServerSession()
  const capabilityToken = extractAccessToken(request)
  const order = await readOrderAuthorized(id, {
    capabilityToken,
    userId: session?.user.id,
  })
  if (order === null) {
    return Response.json({ error: "Order not found" }, { status: 404 })
  }
  return Response.json({ order: serializeOrder(order) })
}
