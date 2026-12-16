import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

import { hexToBytes, isHash256 } from "@workspace/fiber"
import type { PriceSources } from "@workspace/pricing"
import type { Network } from "@workspace/providers"
import { customType } from "drizzle-orm/pg-core"

import type {
  NodeLiquidityRow,
  OrderRow,
  OrderSecretRow,
  PayRequestRow,
  PriceTickRow,
  SavedRecipientRow,
} from "./schema/index.ts"
import type {
  NodeLiquidity,
  PayRequest,
  PriceTick,
  PublicOrder,
  SavedRecipient,
  WorkerOrder,
} from "./types.ts"

const TOKEN_BYTES = 32
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType() {
    return "bytea"
  },
  toDriver(value: Uint8Array): Buffer {
    return Buffer.from(value)
  },
  fromDriver(value: unknown): Uint8Array {
    return bytesFromDriver(value)
  },
})

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value)
}

export function newCapabilityToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url")
}

export function hashCapabilityToken(token: string): Uint8Array {
  return new Uint8Array(createHash("sha256").update(token).digest())
}

export function capabilityTokenMatches(
  token: string,
  hash: Uint8Array
): boolean {
  if (token.length === 0) return false
  const computed = hashCapabilityToken(token)
  if (computed.length !== hash.length) return false
  return timingSafeEqual(computed, hash)
}

export function toPriceTick(row: PriceTickRow): PriceTick {
  return {
    id: row.id,
    coingeckoUsd: row.coingeckoUsd,
    binanceCkbUsdt: row.binanceCkbUsdt,
    rates: row.rates,
    fetchedAt: asDate(row.fetchedAt),
    createdAt: asDate(row.createdAt),
  }
}

export function priceSourcesFromTick(tick: PriceTick): PriceSources {
  return {
    coingeckoUsd: tick.coingeckoUsd,
    coingeckoNgn: tick.rates.NGN,
    coingeckoGhs: tick.rates.GHS,
    coingeckoKes: tick.rates.KES,
    coingeckoGbp: tick.rates.GBP,
    coingeckoEur: tick.rates.EUR,
    binanceCkbUsdt: tick.binanceCkbUsdt,
    fetchedAt: tick.fetchedAt,
  }
}

export function toNodeLiquidity(row: NodeLiquidityRow): NodeLiquidity {
  return {
    asset: row.asset,
    maxInboundShannons: asBigint(row.maxInboundShannons),
    totalInboundShannons: asBigint(row.totalInboundShannons),
    totalOutboundShannons: asBigint(row.totalOutboundShannons),
    readyChannels: row.readyChannels,
    checkedAt: asDate(row.checkedAt),
    updatedAt: asDate(row.updatedAt),
  }
}

export function toPublicOrder(row: OrderRow): PublicOrder {
  return {
    id: row.id,
    userId: row.userId,
    payRequestId: row.payRequestId,
    deliverAt: asDateOrNull(row.deliverAt),
    status: row.status,
    asset: row.asset,
    product: row.product,
    network: row.network as Network,
    recipient: row.recipient,
    variationCode: row.variationCode,
    currency: row.currency,
    amountMinor: row.amountMinor,
    feeMinor: row.feeMinor,
    amountUsdCents: row.amountUsdCents,
    spread: row.spread,
    fiatPerCkb: row.fiatPerCkb,
    amountShannons: asBigint(row.amountShannons),
    priceTickId: row.priceTickId,
    quotedAt: asDate(row.quotedAt),
    quoteExpiresAt: asDate(row.quoteExpiresAt),
    paymentHash: row.paymentHash,
    hashAlgorithm: row.hashAlgorithm,
    revealedPreimage: row.revealedPreimage,
    invoiceAddress: row.invoiceAddress,
    fiberStatus: row.fiberStatus,
    receivedAt: asDateOrNull(row.receivedAt),
    holdDeadlineAt: asDateOrNull(row.holdDeadlineAt),
    demoPayStatus: row.demoPayStatus,
    demoPayRequestedAt: asDateOrNull(row.demoPayRequestedAt),
    demoPayError: row.demoPayError,
    demoDryRunFeeShannons:
      row.demoDryRunFeeShannons === null
        ? null
        : asBigint(row.demoDryRunFeeShannons),
    demoDryRunHops: row.demoDryRunHops,
    provider: row.provider,
    requestId: row.requestId,
    providerStatus: row.providerStatus,
    providerRef: row.providerRef,
    providerToken: row.providerToken,
    nextCheckAt: asDateOrNull(row.nextCheckAt),
    attemptCount: row.attemptCount,
    lastError: row.lastError,
    createdAt: asDate(row.createdAt),
    updatedAt: asDate(row.updatedAt),
  }
}

export function toSavedRecipient(row: SavedRecipientRow): SavedRecipient {
  return {
    id: row.id,
    userId: row.userId,
    label: row.label,
    product: row.product,
    network: row.network as Network,
    recipient: row.recipient,
    variationCode: row.variationCode,
    currency: row.currency,
    defaultAmountMinor: row.defaultAmountMinor,
    createdAt: asDate(row.createdAt),
    updatedAt: asDate(row.updatedAt),
  }
}

export function toPayRequest(row: PayRequestRow): PayRequest {
  return {
    id: row.id,
    slug: row.slug,
    creatorUserId: row.creatorUserId,
    requesterName: row.requesterName,
    note: row.note,
    product: row.product,
    network: row.network as Network,
    recipient: row.recipient,
    variationCode: row.variationCode,
    currency: row.currency,
    amountMinor: row.amountMinor,
    latestOrderId: row.latestOrderId,
    fulfilledAt: asDateOrNull(row.fulfilledAt),
    createdAt: asDate(row.createdAt),
    updatedAt: asDate(row.updatedAt),
  }
}

export function toWorkerOrder(
  row: OrderRow,
  secret: OrderSecretRow | null = null
): WorkerOrder {
  return {
    ...toPublicOrder(row),
    preimageCiphertext: secret ? asBytes(secret.preimageCiphertext) : null,
    preimageNonce: secret ? asBytes(secret.preimageNonce) : null,
    preimageTag: secret ? asBytes(secret.preimageTag) : null,
    invoiceClaimedAt: secret ? asDateOrNull(secret.invoiceClaimedAt) : null,
  }
}

export function requiredRow<T>(row: T | undefined, message: string): T {
  if (row === undefined) throw new Error(message)
  return row
}

export function requiredText(value: string, name: string, max: number): string {
  if (typeof value !== "string") {
    throw new Error(`${name} is required`)
  }
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > max) {
    throw new Error(`${name} must be 1-${max} characters`)
  }
  return trimmed
}

export function normalizePaymentHash(value: string): string {
  const lowered = value.trim().toLowerCase()
  if (!isHash256(lowered)) {
    throw new Error("paymentHash must be a 32-byte 0x-prefixed hash")
  }
  return lowered
}

function bytesFromDriver(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return new Uint8Array(value)
  if (typeof value === "string") {
    const hex = value.startsWith("\\x") ? value.slice(2) : value
    if (!/^[0-9a-fA-F]*$/.test(hex) || hex.length % 2 !== 0) {
      throw new Error("invalid bytea from database")
    }
    return hexToBytes(`0x${hex}`)
  }
  throw new Error("invalid bytea from database")
}

function asBytes(value: Uint8Array | null): Uint8Array | null {
  if (value === null) return null
  return new Uint8Array(value)
}

function asBigint(value: bigint | string): bigint {
  return typeof value === "bigint" ? value : BigInt(value)
}

function asDate(value: Date | string): Date {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error("invalid timestamp from database")
    }
    return value
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("invalid timestamp from database")
  }
  return parsed
}

function asDateOrNull(value: Date | null): Date | null {
  if (value === null) return null
  return asDate(value)
}
