import { getPayRequestBySlug } from "@workspace/db/web"

import { serializeOrder, serializePayRequest } from "@/lib/serialize"

export const dynamic = "force-dynamic"

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
): Promise<Response> {
  const { slug } = await context.params
  const found = await getPayRequestBySlug(slug)
  if (found === null) {
    return Response.json({ error: "Pay request not found" }, { status: 404 })
  }
  return Response.json({
    payRequest: serializePayRequest(found.request),
    latestOrder: found.latestOrder
      ? { ...serializeOrder(found.latestOrder), providerToken: null }
      : null,
  })
}
