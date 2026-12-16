import { MAX_ORDER_AMOUNT_NGN } from "@workspace/db/limits"
import {
  createPayRequest,
  freshPriceTick,
  latestPriceTick,
  listPayRequestsForUser,
} from "@workspace/db/web"
import {
  ProviderError,
  isFiatCurrency,
  normalizeTarget,
  type Network,
  type Product,
} from "@workspace/providers"

import { UNITS_PER_USD, toNgn } from "@/lib/markets"
import {
  NO_STORE_HEADERS,
  errorResponse,
  readJsonObject,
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
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new ProviderError(
        "amount must be a positive whole number in the face currency",
        "invalid"
      )
    }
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
    const amountNgn = toNgn(amount, currency, {
      ngnPerCkb: tick?.coingeckoNgn ?? UNITS_PER_USD.NGN,
      usdPerCkb: tick?.coingeckoUsd ?? 1,
    })
    if (amountNgn > MAX_ORDER_AMOUNT_NGN) {
      return Response.json(
        {
          error: `Requested amount exceeds the maximum order cap of ₦${MAX_ORDER_AMOUNT_NGN.toLocaleString("en-NG")}`,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    const created = await createPayRequest({
      creatorUserId: session?.user.id,
      requesterName: String(body.requesterName ?? ""),
      note: typeof body.note === "string" ? body.note : undefined,
      product: target.product,
      network: target.network,
      recipient: target.recipient,
      variationCode: target.variationCode,
      currency,
      amount,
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
