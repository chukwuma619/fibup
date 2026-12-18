import {
  MAX_ORDER_AMOUNT_USD,
  MAX_ORDER_AMOUNT_USD_CENTS,
} from "@workspace/db/limits"
import {
  OrderConflict,
  createOrder,
  freshPriceTick,
  getNodeLiquidity,
  latestPriceTick,
  priceSourcesFromTick,
  type PublicOrder,
} from "@workspace/db/web"
import {
  PriceError,
  fromMinorUnits,
  lockMinorQuote,
  toMinorUnits,
} from "@workspace/pricing"
import {
  ProviderError,
  normalizeTarget,
  type Network,
  type Product,
  type ProviderName,
} from "@workspace/providers"
import {
  PRODUCT_CATALOG,
  variationsForSelection,
} from "@workspace/providers/catalog"

import { UNITS_PER_USD, isCurrency, type CurrencyCode } from "@/lib/markets"
import { STORE_PRODUCTS, productCurrency } from "@/lib/store-catalog"

import {
  formatShannonsToCkb,
  serializeNodeLiquidity,
  serializeOrder,
  serializePriceTick,
} from "./serialize"

export const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const
const MAX_LIQUIDITY_AGE_MS = 5 * 60_000

export function buildFiberChallengeHeader(
  order: ReturnType<typeof serializeOrder>
): string | null {
  if (order.invoiceAddress === null) return null
  const fiberNetwork = order.invoiceAddress.toLowerCase().startsWith("fibb")
    ? "mainnet"
    : "testnet"
  return `Fiber invoice="${order.invoiceAddress}", payment_hash="${order.paymentHash ?? ""}", amount_shannons="${order.amountShannons}", asset="CKB", network="${fiberNetwork}", expires="${order.quoteExpiresAt}", order="${order.id}"`
}

export async function readJsonObject(
  request: Request
): Promise<Record<string, unknown>> {
  const body: unknown = await request.json()
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ProviderError("Request body must be a JSON object", "invalid")
  }
  return body as Record<string, unknown>
}

export function requireTextField(
  value: unknown,
  name: string,
  max: number
): string {
  if (typeof value !== "string") {
    throw new ProviderError(`${name} is required`, "invalid")
  }
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > max) {
    throw new ProviderError(`${name} must be 1-${max} characters`, "invalid")
  }
  return trimmed
}

export function optionalTextField(
  value: unknown,
  name: string,
  max: number
): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== "string") {
    throw new ProviderError(`${name} must be a string`, "invalid")
  }
  const trimmed = value.trim()
  if (trimmed.length === 0) return undefined
  if (trimmed.length > max) {
    throw new ProviderError(`${name} must be 1-${max} characters`, "invalid")
  }
  return trimmed
}

export function validateOrderCatalogPricing(input: {
  product: Product
  network: Network
  variationCode?: string
  amount: number
  currency: CurrencyCode
}): void {
  const { product, network, variationCode, amount, currency } = input

  if (product === "airtime" || product === "electricity") {
    const subCategory = product === "airtime" ? "telco" : "electricity"
    const storeMatch = STORE_PRODUCTS.find(
      (item) =>
        item.subCategory === subCategory &&
        item.backendNetwork === network &&
        productCurrency(item) === currency
    )
    if (
      storeMatch &&
      storeMatch.minAmount !== undefined &&
      storeMatch.maxAmount !== undefined
    ) {
      if (amount < storeMatch.minAmount || amount > storeMatch.maxAmount) {
        throw new ProviderError(
          `amount must be between ${storeMatch.minAmount} and ${storeMatch.maxAmount} ${currency}`,
          "invalid"
        )
      }
      return
    }
    const catalogEntry = PRODUCT_CATALOG.find((entry) => entry.id === product)
    if (catalogEntry) {
      const approxUsdCents = Math.round(
        (amount * 100) / UNITS_PER_USD[currency]
      )
      const approxNgn = Math.round(
        (amount / UNITS_PER_USD[currency]) * UNITS_PER_USD.NGN
      )
      if (
        approxNgn < catalogEntry.minAmountNgn ||
        approxUsdCents > MAX_ORDER_AMOUNT_USD_CENTS
      ) {
        throw new ProviderError(
          `amount must be between ₦${catalogEntry.minAmountNgn} equivalent and $${MAX_ORDER_AMOUNT_USD}`,
          "invalid"
        )
      }
    }
    return
  }

  // Fixed-price products: data, esim, gift-card, tv
  if (!variationCode || variationCode.trim().length === 0) {
    throw new ProviderError(
      `variationCode is required for ${product}`,
      "invalid"
    )
  }

  const subCategory = product === "data" ? "telco" : product
  const storeMatches = STORE_PRODUCTS.filter(
    (item) =>
      item.subCategory === subCategory && item.backendNetwork === network
  )

  const candidates: Array<{ currency: CurrencyCode; amount: number }> = []
  for (const store of storeMatches) {
    const storeCurrency = productCurrency(store)
    const plans =
      product === "data"
        ? store.dataPlans
        : product === "gift-card"
          ? store.denominations
          : store.plans
    const matched = plans?.find((plan) => plan.code === variationCode)
    if (matched) {
      candidates.push({ currency: storeCurrency, amount: matched.amount })
    }
  }

  if (candidates.length === 0) {
    const fallback = variationsForSelection(product, network).find(
      (v) => v.code === variationCode
    )
    if (fallback) {
      const expectedCurrency: CurrencyCode =
        fallback.currency ?? (fallback.usdFace !== undefined ? "USD" : "NGN")
      const expectedAmount =
        fallback.faceAmount ?? fallback.usdFace ?? fallback.amountNgn
      if (expectedAmount !== undefined) {
        candidates.push({ currency: expectedCurrency, amount: expectedAmount })
      }
    }
  }

  if (candidates.length === 0) {
    throw new ProviderError(
      `Unknown variationCode "${variationCode}" for ${product}/${network}`,
      "invalid"
    )
  }

  const amountMinor = toMinorUnits(amount)
  const exact = candidates.some(
    (candidate) =>
      candidate.currency === currency &&
      Math.round(candidate.amount * 100) === amountMinor
  )
  if (!exact) {
    const expectedList = candidates
      .map((candidate) => `${candidate.amount} ${candidate.currency}`)
      .join(" or ")
    throw new ProviderError(
      `amount/currency mismatch for variationCode "${variationCode}": expected ${expectedList}`,
      "invalid"
    )
  }
}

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
  return process.env.DEMO_BUYER_ENABLED === "true"
}

export function extractAccessToken(request: Request): string | null {
  const header = request.headers.get("authorization")
  if (header && /^Bearer\s+/i.test(header)) {
    const bearer = header.replace(/^Bearer\s+/i, "").trim()
    if (bearer.length > 0) return bearer
  }
  const url = new URL(request.url)
  const queryToken = url.searchParams.get("token")?.trim()
  if (queryToken) return queryToken
  return null
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ProviderError) {
    return Response.json(
      { error: error.message },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
  if (error instanceof SyntaxError) {
    return Response.json(
      { error: "Invalid JSON request body" },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
  if (error instanceof PriceError) {
    return Response.json(
      { error: error.message },
      {
        status: error.code === "stale" ? 503 : 400,
        headers: NO_STORE_HEADERS,
      }
    )
  }
  if (error instanceof OrderConflict) {
    return Response.json(
      { error: error.message },
      { status: 409, headers: NO_STORE_HEADERS }
    )
  }
  console.error("[api] unexpected error:", error)
  return Response.json(
    { error: "Internal server error" },
    { status: 500, headers: NO_STORE_HEADERS }
  )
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
    { status: 201, headers: NO_STORE_HEADERS }
  )
}

async function previewQuoteWithCurrency(
  input: QuoteOrderInput,
  currency: CurrencyCode
) {
  const amountMinor = toMinorUnits(input.amount)
  const target = normalizeTarget({
    product: input.product as Product,
    network: input.network as Network,
    recipient: input.recipient,
    variationCode: input.variationCode,
  })
  validateOrderCatalogPricing({
    product: target.product,
    network: target.network,
    variationCode: target.variationCode,
    amount: input.amount,
    currency,
  })
  const now = new Date()
  const tick = (await freshPriceTick(now)) ?? (await latestPriceTick())
  if (tick === null) {
    throw new PriceError(
      "No cached CKB price yet. Ensure apps/worker is running.",
      "stale"
    )
  }
  const quote = lockMinorQuote({
    amountMinor,
    currency,
    tick: priceSourcesFromTick(tick),
    quotedAt: now,
  })
  if (quote.amountUsdCents > MAX_ORDER_AMOUNT_USD_CENTS) {
    throw new ProviderError(
      `Order amount exceeds maximum allowed ($${MAX_ORDER_AMOUNT_USD} USD equivalent)`,
      "invalid"
    )
  }
  const rawLiquidity = await getNodeLiquidity("CKB")
  const liquidityFresh =
    rawLiquidity !== null &&
    now.getTime() - rawLiquidity.checkedAt.getTime() <= MAX_LIQUIDITY_AGE_MS
  const liquidity = liquidityFresh ? rawLiquidity : null
  const hasCapacity =
    liquidity === null
      ? null
      : liquidity.readyChannels > 0 &&
        liquidity.maxInboundShannons >= quote.amountShannons

  return {
    target,
    tick: serializePriceTick(tick),
    quote: {
      currency,
      amount: fromMinorUnits(quote.amountMinor),
      fee: fromMinorUnits(quote.feeMinor),
      amountMinor: quote.amountMinor,
      feeMinor: quote.feeMinor,
      amountUsdCents: quote.amountUsdCents,
      spread: quote.spread,
      fiatPerCkb: quote.fiatPerCkb,
      rates: tick.rates,
      amountShannons: quote.amountShannons.toString(),
      amountCkb: formatShannonsToCkb(quote.amountShannons),
      quotedAt: quote.quotedAt.toISOString(),
      quoteExpiresAt: quote.quoteExpiresAt.toISOString(),
      rateLabel: quote.rateLabel,
    },
    liquidity: rawLiquidity ? serializeNodeLiquidity(rawLiquidity) : null,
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
  if (input.deliverInMinutes !== undefined) {
    if (
      typeof input.deliverInMinutes !== "number" ||
      !Number.isFinite(input.deliverInMinutes) ||
      !Number.isInteger(input.deliverInMinutes) ||
      input.deliverInMinutes <= 0
    ) {
      throw new ProviderError(
        "deliverInMinutes must be a positive whole number",
        "invalid"
      )
    }
    deliverAt = new Date(now.getTime() + input.deliverInMinutes * 60_000)
  }
  const { order, capabilityToken } = await createOrder({
    product: preview.target.product,
    network: preview.target.network,
    recipient: preview.target.recipient,
    variationCode: preview.target.variationCode,
    currency,
    amountMinor: preview.quote.amountMinor,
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
