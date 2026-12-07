import { requestDemoPay } from "@workspace/db/web"

import { extractAccessToken, isDemoBuyerEnabled } from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  if (!isDemoBuyerEnabled()) {
    return Response.json(
      {
        error:
          "Hosted testnet demo buyer wallet is not configured on this server.",
      },
      { status: 503 }
    )
  }
  const { id } = await context.params
  const session = await getServerSession()
  const capabilityToken = extractAccessToken(request)
  const result = await requestDemoPay(id, {
    capabilityToken,
    userId: session?.user.id,
  })
  if (!result.ok) {
    return Response.json({ error: result.message }, { status: result.status })
  }
  return Response.json({ order: serializeOrder(result.order) })
}
