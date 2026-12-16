import { listOrdersForUser } from "@workspace/db/web"

import {
  NO_STORE_HEADERS,
  createdOrderResponse,
  errorResponse,
  parseQuoteOrderInput,
  placeTopupOrder,
  readJsonObject,
} from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET(): Promise<Response> {
  try {
    const session = await getServerSession()
    if (session === null) {
      return Response.json({ orders: [] }, { headers: NO_STORE_HEADERS })
    }
    const list = await listOrdersForUser(session.user.id)
    return Response.json(
      { orders: list.map(serializeOrder) },
      { headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await getServerSession()
    const body = await readJsonObject(request)
    const created = await placeTopupOrder({
      ...parseQuoteOrderInput(body),
      userId: session?.user.id,
    })
    return createdOrderResponse(created)
  } catch (error) {
    return errorResponse(error)
  }
}
