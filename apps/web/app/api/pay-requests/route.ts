import {
  MAX_ORDER_AMOUNT_USD,
  MAX_ORDER_AMOUNT_USD_CENTS,
} from "@workspace/db/limits"
import {
  createPayRequest,
  freshPriceTick,
  latestPriceTick,
  listPayRequestsForUser,
} from "@workspace/db/web"
import { toMinorUnits } from "@workspace/pricing"
import {
  isFiatCurrency,
  normalizeTarget,
  type Network,
  type Product,
} from "@workspace/providers"

import { defaultLiveRates, toUsdCents } from "@/lib/markets"
import {
  NO_STORE_HEADERS,
  errorResponse,
  optionalTextField,
  readJsonObject,
  requireTextField,
  validateOrderCatalogPricing,
} from "@/lib/orders-api"
import { serializePayRequest } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET(): Promise<Response> {
  try {
    const session = await getServerSession()
    if (session === null) {
      return Response.json({ payRequests: [] }, { headers: NO_STORE_HEADERS })
    }
    const items = await listPayRequestsForUser(session.user.id)
    return Response.json(
      { payRequests: items.map(serializePayRequest) },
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
    const currency = String(body.currency ?? "")
    if (!isFiatCurrency(currency)) {
      return Response.json(
        { error: "currency must be NGN, GHS, KES, GBP, EUR, or USD" },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    const amount = Number(body.amount)
    const amountMinor = toMinorUnits(amount)
    const target = normalizeTarget({
      product: String(body.product ?? "") as Product,
      network: String(body.network ?? "") as Network,
      recipient: String(body.recipient ?? ""),
      variationCode:
        typeof body.variationCode === "string" ? body.variationCode : undefined,
    })
    validateOrderCatalogPricing({
      product: target.product,
      network: target.network,
      variationCode: target.variationCode,
      amount,
      currency,
    })
    const tick = (await freshPriceTick(new Date())) ?? (await latestPriceTick())
    const rates = tick ? tick.rates : defaultLiveRates()
    const amountUsdCents = toUsdCents(amountMinor, currency, rates)
    if (amountUsdCents > MAX_ORDER_AMOUNT_USD_CENTS) {
      return Response.json(
        {
          error: `Requested amount exceeds the maximum order cap of $${MAX_ORDER_AMOUNT_USD}`,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    const requesterName = requireTextField(
      body.requesterName,
      "requesterName",
      60
    )
    const note = optionalTextField(body.note, "note", 140)
    const created = await createPayRequest({
      creatorUserId: session?.user.id,
      requesterName,
      note,
      product: target.product,
      network: target.network,
      recipient: target.recipient,
      variationCode: target.variationCode,
      currency,
      amountMinor,
    })
    return Response.json(
      {
        payRequest: serializePayRequest(created),
        shareUrl: `/pay/${created.slug}`,
      },
      { status: 201, headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    return errorResponse(error)
  }
}
