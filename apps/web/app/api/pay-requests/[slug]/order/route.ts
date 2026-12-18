import { OPEN_HOLD_STATUSES } from "@workspace/db/limits"
import { getPayRequestBySlug } from "@workspace/db/web"
import { fromMinorUnits } from "@workspace/pricing"

import {
  NO_STORE_HEADERS,
  errorResponse,
  placeTopupOrder,
} from "@/lib/orders-api"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function POST(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
): Promise<Response> {
  try {
    const { slug } = await context.params
    const [found, session] = await Promise.all([
      getPayRequestBySlug(slug),
      getServerSession(),
    ])
    if (found === null) {
      return Response.json(
        { error: "Pay request not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      )
    }
    if (found.request.fulfilledAt !== null) {
      return Response.json(
        { error: "This family request has already been fulfilled" },
        { status: 409, headers: NO_STORE_HEADERS }
      )
    }
    if (
      found.latestOrder !== null &&
      (OPEN_HOLD_STATUSES as readonly string[]).includes(
        found.latestOrder.status
      )
    ) {
      return Response.json(
        { error: "A payment for this family request is already in progress" },
        { status: 409, headers: NO_STORE_HEADERS }
      )
    }
    const created = await placeTopupOrder({
      product: found.request.product,
      network: found.request.network,
      recipient: found.request.recipient,
      variationCode: found.request.variationCode ?? undefined,
      amount: fromMinorUnits(found.request.amountMinor),
      currency: found.request.currency,
      payRequestId: found.request.id,
      userId: session?.user.id,
    })
    return Response.json(
      {
        order: created.serialized,
        capabilityToken: created.capabilityToken,
        orderUrl: `/orders/${created.order.id}?token=${encodeURIComponent(created.capabilityToken)}`,
      },
      { status: 201, headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    return errorResponse(error)
  }
}
