import {
  OrderConflict,
  createOrder,
  freshPriceTick,
  getNodeLiquidity,
  latestPriceTick,
  type PublicOrder,
} from "@workspace/db/web"
import { PriceError, lockQuote } from "@workspace/pricing"
import {
  ProviderError,
  normalizeTarget,
  type Network,
  type Product,
  type ProviderName,
} from "@workspace/providers"

import { faceFee, isCurrency, toNgn, type CurrencyCode } from "@/lib/markets"

import {
  formatShannonsToCkb,
  serializeNodeLiquidity,
  serializeOrder,
  serializePriceTick,
} from "./serialize"

export function requireCurrency(value: string): CurrencyCode {
  if (!isCurrency(value)) {
    throw new ProviderError(
      "currency must be NGN, GHS, KES, GBP, EUR, or USD",
      "invalid"
    )
  }
  return value
}

export function activeProvider(): ProviderName {
  return "mock"
}

export function isDemoBuyerEnabled(): boolean {
  return (
    process.env.DEMO_BUYER_ENABLED === "true" ||
    Boolean(process.env.DEMO_BUYER_FIBER_RPC_URL?.trim())
  )
}

export function extractAccessToken(request: Request): string | null {
  const url = new URL(request.url)
  const queryToken = url.searchParams.get("token")?.trim()
  if (queryToken) return queryToken
  const header = request.headers.get("authorization")
  if (header && /^Bearer\s+/i.test(header)) {
    const bearer = header.replace(/^Bearer\s+/i, "").trim()
    if (bearer.length > 0) return bearer
  }
  return null
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ProviderError) {
    return Response.json({ error: error.message }, { status: 400 })
  }
  if (error instanceof PriceError) {
    return Response.json(
      { error: error.message },
      { status: error.code === "stale" ? 503 : 400 }
    )
  }
  if (error instanceof OrderConflict) {
    return Response.json({ error: error.message }, { status: 409 })
  }
  const message = error instanceof Error ? error.message : "Request failed"
  return Response.json({ error: message }, { status: 400 })
}

export type QuoteOrderInput = {
  product: string
  network: string
  recipient: string
  variationCode?: string
  amount: number
  currency: string
  deliverInMinutes?: number
}

export function parseQuoteOrderInput(
  body: Record<string, unknown>
): QuoteOrderInput {
  return {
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
  }
}

export function createdOrderResponse(created: {
  order: Pick<PublicOrder, "id">
  capabilityToken: string
  serialized: ReturnType<typeof serializeOrder>
}): Response {
  return Response.json(
    {
      order: created.serialized,
      capabilityToken: created.capabilityToken,
      orderUrl: `/orders/${created.order.id}?token=${encodeURIComponent(created.capabilityToken)}`,
    },
    { status: 201 }
  )
}

async function previewQuoteWithCurrency(
  input: QuoteOrderInput,
  currency: CurrencyCode
) {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
    throw new ProviderError(
      "amount must be a positive whole number in the face currency",
      "invalid"
    )
  }
  const target = normalizeTarget({
    product: input.product as Product,
    network: input.network as Network,
    recipient: input.recipient,
    variationCode: input.variationCode,
  })
  const now = new Date()
  const tick = (await freshPriceTick(now)) ?? (await latestPriceTick())
  if (tick === null) {
    throw new PriceError(
      "No cached CKB price yet. Ensure apps/worker is running.",
      "stale"
    )
  }
  const amountNgn = toNgn(input.amount, currency, {
    ngnPerCkb: tick.coingeckoNgn,
    usdPerCkb: tick.coingeckoUsd,
  })
  const quote = lockQuote({
    amountNgn,
    tick: {
      coingeckoUsd: tick.coingeckoUsd,
      coingeckoNgn: tick.coingeckoNgn,
      binanceCkbUsdt: tick.binanceCkbUsdt,
      fetchedAt: tick.fetchedAt,
    },
    quotedAt: now,
  })
  const liquidity = await getNodeLiquidity("CKB")
  const hasCapacity =
    liquidity === null
      ? null
      : liquidity.readyChannels > 0 &&
        liquidity.maxInboundShannons >= quote.amountShannons

  return {
    target,
    tick: serializePriceTick(tick),
    quote: {
      amountNgn: quote.amountNgn,
      feeNgn: quote.feeNgn,
      totalNgn: quote.amountNgn + quote.feeNgn,
      spread: quote.spread,
      ngnPerCkb: quote.ngnPerCkb,
      amountShannons: quote.amountShannons.toString(),
      amountCkb: formatShannonsToCkb(quote.amountShannons, { round: true }),
      quotedAt: quote.quotedAt.toISOString(),
      quoteExpiresAt: quote.quoteExpiresAt.toISOString(),
      rateLabel: quote.rateLabel,
    },
    liquidity: liquidity ? serializeNodeLiquidity(liquidity) : null,
    hasCapacity,
  }
}

export async function previewQuote(input: QuoteOrderInput) {
  const currency = requireCurrency(input.currency)
  return previewQuoteWithCurrency(input, currency)
}

export async function placeTopupOrder(
  input: QuoteOrderInput & {
    userId?: string
    payRequestId?: string
  }
): Promise<{
  order: PublicOrder
  capabilityToken: string
  serialized: ReturnType<typeof serializeOrder>
}> {
  const currency = requireCurrency(input.currency)
  const preview = await previewQuoteWithCurrency(input, currency)
  if (preview.liquidity !== null && preview.hasCapacity === false) {
    throw new OrderConflict(
      `Requested amount (${preview.quote.amountCkb} CKB) exceeds current Fiber node max inbound channel capacity (${preview.liquidity.maxInboundCkb} CKB).`
    )
  }
  const now = new Date()
  let deliverAt: Date | undefined
  if (
    input.deliverInMinutes !== undefined &&
    Number.isFinite(input.deliverInMinutes) &&
    input.deliverInMinutes > 0
  ) {
    deliverAt = new Date(
      now.getTime() + Math.round(input.deliverInMinutes) * 60_000
    )
  }
  const { order, capabilityToken } = await createOrder({
    product: preview.target.product,
    network: preview.target.network,
    recipient: preview.target.recipient,
    variationCode: preview.target.variationCode,
    currency,
    amount: input.amount,
    fee: faceFee(input.amount, currency),
    amountNgn: preview.quote.amountNgn,
    priceTickId: preview.tick.id,
    provider: activeProvider(),
    userId: input.userId,
    payRequestId: input.payRequestId,
    deliverAt,
    quotedAt: now,
    now,
  })
  return {
    order,
    capabilityToken,
    serialized: serializeOrder(order),
  }
}
