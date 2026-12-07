import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

import { isHash256 } from "@workspace/fiber"
import { customType } from "drizzle-orm/pg-core"

import type { OrderRow, PriceTickRow } from "../schema.ts"
import type { NewOrder, PriceTick, PublicOrder, WorkerOrder } from "./types.ts"

const TOKEN_BYTES = 32

export const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType() {
    return "bytea"
  },
  toDriver(value: Uint8Array): Buffer {
    return Buffer.from(value)
  },
  fromDriver(value: Buffer): Uint8Array {
    return new Uint8Array(value)
  },
})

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
    coingeckoNgn: row.coingeckoNgn,
    binanceCkbUsdt: row.binanceCkbUsdt,
    impliedBinanceNgn: row.impliedBinanceNgn,
    fetchedAt: asDate(row.fetchedAt),
    createdAt: asDate(row.createdAt),
  }
}

export function toPublicOrder(row: OrderRow): PublicOrder {
  return {
    id: row.id,
    status: row.status,
    product: row.product,
    network: row.network,
    recipient: row.recipient,
    variationCode: row.variationCode,
    amountNgn: row.amountNgn,
    feeNgn: row.feeNgn,
    spread: row.spread,
    ngnPerCkb: row.ngnPerCkb,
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
    provider: row.provider,
    requestId: row.requestId,
    providerStatus: row.providerStatus,
    providerRef: row.providerRef,
    createdAt: asDate(row.createdAt),
    updatedAt: asDate(row.updatedAt),
  }
}

export function toWorkerOrder(row: OrderRow): WorkerOrder {
  return {
    ...toPublicOrder(row),
    preimageCiphertext: asBytes(row.preimageCiphertext),
    preimageNonce: asBytes(row.preimageNonce),
    preimageTag: asBytes(row.preimageTag),
    invoiceClaimedAt: asDateOrNull(row.invoiceClaimedAt),
  }
}

export function workerOrNull(row: OrderRow | null): WorkerOrder | null {
  return row === null ? null : toWorkerOrder(row)
}

export function requiredRow(row: OrderRow | undefined, message: string): OrderRow {
  if (row === undefined) throw new Error(message)
  return row
}

export function variationFor(
  product: NewOrder["product"],
  variationCode: string | undefined
): string | null {
  const trimmed = variationCode?.trim() ?? ""
  switch (product) {
    case "airtime":
      if (trimmed !== "") {
        throw new Error("variationCode is only valid for data")
      }
      return null
    case "data":
      return requiredText(trimmed, "variationCode", 64)
    default: {
      const exhaustive: never = product
      throw new Error(`unsupported product: ${String(exhaustive)}`)
    }
  }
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

function asBytes(value: Uint8Array | null): Uint8Array | null {
  if (value === null) return null
  return new Uint8Array(value)
}

function asBigint(value: bigint | string): bigint {
  return typeof value === "bigint" ? value : BigInt(value)
}

function asDate(value: Date): Date {
  if (value instanceof Date) return value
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
