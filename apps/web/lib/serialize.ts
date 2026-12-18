import type {
  NodeLiquidity,
  PayRequest,
  PriceTick,
  PublicOrder,
  SavedRecipient,
} from "@workspace/db/web"
import {
  SHANNONS_PER_CKB,
  fromMinorUnits,
  type LiveRates,
} from "@workspace/pricing"

export type SerializedOrder = {
  id: string
  userId: string | null
  payRequestId: string | null
  deliverAt: string | null
  status: PublicOrder["status"]
  asset: PublicOrder["asset"]
  product: PublicOrder["product"]
  network: PublicOrder["network"]
  recipient: string
  variationCode: string | null
  currency: string
  amount: number
  fee: number
  amountMinor: number
  feeMinor: number
  amountUsdCents: number
  spread: number
  fiatPerCkb: number
  amountShannons: string
  amountCkb: string
  priceTickId: string
  quotedAt: string
  quoteExpiresAt: string
  paymentHash: string | null
  hashAlgorithm: PublicOrder["hashAlgorithm"]
  revealedPreimage: string | null
  invoiceAddress: string | null
  fiberStatus: PublicOrder["fiberStatus"]
  receivedAt: string | null
  holdDeadlineAt: string | null
  demoPayStatus: PublicOrder["demoPayStatus"]
  demoPayRequestedAt: string | null
  demoPayError: string | null
  demoDryRunFeeShannons: string | null
  demoDryRunHops: number | null
  provider: PublicOrder["provider"]
  requestId: string | null
  providerStatus: PublicOrder["providerStatus"]
  providerRef: string | null
  providerToken: string | null
  attemptCount: number
  lastError: string | null
  createdAt: string
  updatedAt: string
}

export type SerializedPriceTick = {
  id: string
  coingeckoUsd: number
  binanceCkbUsdt: number
  rates: LiveRates
  fetchedAt: string
}

export type SerializedNodeLiquidity = {
  asset: NodeLiquidity["asset"]
  maxInboundShannons: string
  maxInboundCkb: string
  totalInboundShannons: string
  totalInboundCkb: string
  totalOutboundShannons: string
  readyChannels: number
  checkedAt: string
}

export type SerializedSavedRecipient = {
  id: string
  label: string
  product: SavedRecipient["product"]
  network: SavedRecipient["network"]
  recipient: string
  variationCode: string | null
  currency: string
  defaultAmount: number | null
  defaultAmountMinor: number | null
  createdAt: string
}

export type SerializedPayRequest = {
  id: string
  slug: string
  requesterName: string
  note: string | null
  product: PayRequest["product"]
  network: PayRequest["network"]
  recipient: string
  variationCode: string | null
  currency: string
  amount: number
  amountMinor: number
  latestOrderId: string | null
  fulfilledAt: string | null
  createdAt: string
}

export type PublicPayRequestOrderSummary = {
  id: string
  status: PublicOrder["status"]
  providerStatus: PublicOrder["providerStatus"]
  providerRef: string | null
  createdAt: string
  updatedAt: string
}

export function serializePayRequestOrderSummary(
  order: PublicOrder
): PublicPayRequestOrderSummary {
  return {
    id: order.id,
    status: order.status,
    providerStatus: order.providerStatus,
    providerRef: order.providerRef,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  }
}

export function formatShannonsToCkb(
  shannons: bigint | string,
  options?: { round?: boolean }
): string {
  const value = typeof shannons === "bigint" ? shannons : BigInt(shannons)
  const adjusted = options?.round ? value + 5_000n : value
  const whole = adjusted / SHANNONS_PER_CKB
  const frac = (adjusted % SHANNONS_PER_CKB).toString().padStart(8, "0")
  const trimmed = frac.slice(0, 4).replace(/0+$/, "")
  return trimmed.length > 0
    ? `${whole.toLocaleString("en-US")}.${trimmed}`
    : whole.toLocaleString("en-US")
}

export function formatNgn(amount: number): string {
  return `₦${amount.toLocaleString("en-NG")}`
}

export function serializeOrder(order: PublicOrder): SerializedOrder {
  return {
    id: order.id,
    userId: order.userId,
    payRequestId: order.payRequestId,
    deliverAt: order.deliverAt?.toISOString() ?? null,
    status: order.status,
    asset: order.asset,
    product: order.product,
    network: order.network,
    recipient: order.recipient,
    variationCode: order.variationCode,
    currency: order.currency,
    amount: fromMinorUnits(order.amountMinor),
    fee: fromMinorUnits(order.feeMinor),
    amountMinor: order.amountMinor,
    feeMinor: order.feeMinor,
    amountUsdCents: order.amountUsdCents,
    spread: order.spread,
    fiatPerCkb: order.fiatPerCkb,
    amountShannons: order.amountShannons.toString(),
    amountCkb: formatShannonsToCkb(order.amountShannons),
    priceTickId: order.priceTickId,
    quotedAt: order.quotedAt.toISOString(),
    quoteExpiresAt: order.quoteExpiresAt.toISOString(),
    paymentHash: order.paymentHash,
    hashAlgorithm: order.hashAlgorithm,
    revealedPreimage: order.revealedPreimage,
    invoiceAddress: order.invoiceAddress,
    fiberStatus: order.fiberStatus,
    receivedAt: order.receivedAt?.toISOString() ?? null,
    holdDeadlineAt: order.holdDeadlineAt?.toISOString() ?? null,
    demoPayStatus: order.demoPayStatus,
    demoPayRequestedAt: order.demoPayRequestedAt?.toISOString() ?? null,
    demoPayError: order.demoPayError,
    demoDryRunFeeShannons: order.demoDryRunFeeShannons?.toString() ?? null,
    demoDryRunHops: order.demoDryRunHops,
    provider: order.provider,
    requestId: order.requestId,
    providerStatus: order.providerStatus,
    providerRef: order.providerRef,
    providerToken: order.providerToken,
    attemptCount: order.attemptCount,
    lastError: order.lastError,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  }
}

export function serializePriceTick(tick: PriceTick): SerializedPriceTick {
  return {
    id: tick.id,
    coingeckoUsd: tick.coingeckoUsd,
    binanceCkbUsdt: tick.binanceCkbUsdt,
    rates: tick.rates,
    fetchedAt: tick.fetchedAt.toISOString(),
  }
}

export function serializeNodeLiquidity(
  liquidity: NodeLiquidity
): SerializedNodeLiquidity {
  return {
    asset: liquidity.asset,
    maxInboundShannons: liquidity.maxInboundShannons.toString(),
    maxInboundCkb: formatShannonsToCkb(liquidity.maxInboundShannons),
    totalInboundShannons: liquidity.totalInboundShannons.toString(),
    totalInboundCkb: formatShannonsToCkb(liquidity.totalInboundShannons),
    totalOutboundShannons: liquidity.totalOutboundShannons.toString(),
    readyChannels: liquidity.readyChannels,
    checkedAt: liquidity.checkedAt.toISOString(),
  }
}

export function serializeSavedRecipient(
  item: SavedRecipient
): SerializedSavedRecipient {
  return {
    id: item.id,
    label: item.label,
    product: item.product,
    network: item.network,
    recipient: item.recipient,
    variationCode: item.variationCode,
    currency: item.currency,
    defaultAmount:
      item.defaultAmountMinor !== null
        ? fromMinorUnits(item.defaultAmountMinor)
        : null,
    defaultAmountMinor: item.defaultAmountMinor,
    createdAt: item.createdAt.toISOString(),
  }
}

export function serializePayRequest(item: PayRequest): SerializedPayRequest {
  return {
    id: item.id,
    slug: item.slug,
    requesterName: item.requesterName,
    note: item.note,
    product: item.product,
    network: item.network,
    recipient: item.recipient,
    variationCode: item.variationCode,
    currency: item.currency,
    amount: fromMinorUnits(item.amountMinor),
    amountMinor: item.amountMinor,
    latestOrderId: item.latestOrderId,
    fulfilledAt: item.fulfilledAt?.toISOString() ?? null,
    createdAt: item.createdAt.toISOString(),
  }
}
