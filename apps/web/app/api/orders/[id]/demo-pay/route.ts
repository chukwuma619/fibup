import { requestDemoPay } from "@workspace/db/web"

import {
  NO_STORE_HEADERS,
  errorResponse,
  extractAccessToken,
  isDemoBuyerEnabled,
} from "@/lib/orders-api"
import { serializeOrder } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

const DEFAULT_DEMO_BUYER_MAX_SHANNONS = 5_000_000_000n

function readDemoBuyerMaxShannons(): bigint {
  const raw = process.env.DEMO_BUYER_MAX_SHANNONS?.trim()
  if (!raw || !/^\d+$/.test(raw)) return DEFAULT_DEMO_BUYER_MAX_SHANNONS
  const parsed = BigInt(raw)
  return parsed > 0n ? parsed : DEFAULT_DEMO_BUYER_MAX_SHANNONS
}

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
      { status: 503, headers: NO_STORE_HEADERS }
    )
  }
  try {
    const { id } = await context.params
    const session = await getServerSession()
    const capabilityToken = extractAccessToken(request)
    const result = await requestDemoPay(
      id,
      {
        capabilityToken,
        userId: session?.user.id,
      },
      { maxShannons: readDemoBuyerMaxShannons() }
    )
    if (!result.ok) {
      return Response.json(
        { error: result.message },
        { status: result.status, headers: NO_STORE_HEADERS }
      )
    }
    return Response.json(
      { order: serializeOrder(result.order) },
      { headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    return errorResponse(error)
  }
}
