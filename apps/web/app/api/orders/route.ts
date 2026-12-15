import { listOrdersForUser } from "@workspace/db/web"

import {
  createdOrderResponse,
  errorResponse,
  parseQuoteOrderInput,
  placeTopupOrder,
} from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET(): Promise<Response> {
  const session = await getServerSession()
  if (session === null) {
    return Response.json({ orders: [] })
  }
  const list = await listOrdersForUser(session.user.id)
  return Response.json({ orders: list.map(serializeOrder) })
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await getServerSession()
    const body = (await request.json()) as Record<string, unknown>
    const created = await placeTopupOrder({
      ...parseQuoteOrderInput(body),
      userId: session?.user.id,
    })
    return createdOrderResponse(created)
  } catch (error) {
    return errorResponse(error)
  }
}
