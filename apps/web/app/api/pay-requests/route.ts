import { createPayRequest, listPayRequestsForUser } from "@workspace/db/web"
import { type Network, type Product } from "@workspace/providers"

import { errorResponse, requireCurrency } from "@/lib/orders-api"
import { serializePayRequest } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET(): Promise<Response> {
  const session = await getServerSession()
  if (session === null) {
    return Response.json({ payRequests: [] })
  }
  const items = await listPayRequestsForUser(session.user.id)
  return Response.json({
    payRequests: items.map(serializePayRequest),
  })
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await getServerSession()
    const body = (await request.json()) as Record<string, unknown>
    const currency = requireCurrency(String(body.currency ?? ""))
    const created = await createPayRequest({
      creatorUserId: session?.user.id,
      requesterName: String(body.requesterName ?? ""),
      note: typeof body.note === "string" ? body.note : undefined,
      product: String(body.product ?? "") as Product,
      network: String(body.network ?? "") as Network,
      recipient: String(body.recipient ?? ""),
      variationCode:
        typeof body.variationCode === "string" ? body.variationCode : undefined,
      currency,
      amount: Number(body.amount),
    })
    return Response.json(
      {
        payRequest: serializePayRequest(created),
        shareUrl: `/pay/${created.slug}`,
      },
      { status: 201 }
    )
  } catch (error) {
    return errorResponse(error)
  }
}
