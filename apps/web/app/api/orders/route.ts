import { listOrdersForUser } from "@workspace/db/web"

import { errorResponse, placeTopupOrder } from "@/lib/orders-api"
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
      product: String(body.product ?? ""),
      network: String(body.network ?? ""),
      recipient: String(body.recipient ?? ""),
      variationCode:
        typeof body.variationCode === "string" ? body.variationCode : undefined,
      amount: Number(body.amount),
      currency: String(body.currency ?? ""),
      deliverInMinutes:
        body.deliverInMinutes !== undefined && body.deliverInMinutes !== null
          ? Number(body.deliverInMinutes)
          : undefined,
      userId: session?.user.id,
    })
    return Response.json(
      {
        order: created.serialized,
        capabilityToken: created.capabilityToken,
        orderUrl: `/orders/${created.order.id}?token=${encodeURIComponent(created.capabilityToken)}`,
      },
      { status: 201 }
    )
  } catch (error) {
    return errorResponse(error)
  }
}
