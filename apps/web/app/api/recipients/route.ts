import { createSavedRecipient, listSavedRecipients } from "@workspace/db/web"
import type { Network, Product } from "@workspace/providers"

import { errorResponse } from "@/lib/orders-api"
import { serializeSavedRecipient } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET(): Promise<Response> {
  const session = await getServerSession()
  if (session === null) {
    return Response.json({ recipients: [] })
  }
  const items = await listSavedRecipients(session.user.id)
  return Response.json({
    recipients: items.map(serializeSavedRecipient),
  })
}

export async function POST(request: Request): Promise<Response> {
  const session = await getServerSession()
  if (session === null) {
    return Response.json({ error: "Session required" }, { status: 401 })
  }
  try {
    const body = (await request.json()) as Record<string, unknown>
    const created = await createSavedRecipient({
      userId: session.user.id,
      label: String(body.label ?? ""),
      product: String(body.product ?? "") as Product,
      network: String(body.network ?? "") as Network,
      recipient: String(body.recipient ?? ""),
      variationCode:
        typeof body.variationCode === "string" ? body.variationCode : undefined,
      defaultAmountNgn:
        body.defaultAmountNgn !== undefined && body.defaultAmountNgn !== null
          ? Number(body.defaultAmountNgn)
          : undefined,
    })
    return Response.json(
      { recipient: serializeSavedRecipient(created) },
      { status: 201 }
    )
  } catch (error) {
    return errorResponse(error)
  }
}
