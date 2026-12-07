import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

import { hexToBytes, isHash256 } from "@workspace/fiber"
import type { Network, Product } from "@workspace/providers"
import { customType } from "drizzle-orm/pg-core"

import type { OrderRow, PriceTickRow } from "../schema.ts"
import type { PriceTick, PublicOrder, WorkerOrder } from "./types.ts"

const TOKEN_BYTES = 32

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
    providerToken: row.providerToken,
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

export function requiredRow<T>(row: T | undefined, message: string): T {
  if (row === undefined) throw new Error(message)
  return row
}

export function orderTarget(input: {
  product: Product
  network: Network
  recipient: string
  variationCode?: string
}): {
  product: Product
  network: Network
  recipient: string
  variationCode: string | null
} {
  const product = knownProduct(input.product)
  const network = knownNetwork(input.network)
  const recipient = input.recipient.trim()
  if (!/^\d{10,16}$/.test(recipient)) {
    throw new Error("recipient must be 10 to 16 digits")
  }
  const variation = input.variationCode?.trim() ?? ""
  switch (product) {
    case "airtime":
      if (variation !== "") {
        throw new Error("variationCode is only valid for data")
      }
      return { product, network, recipient, variationCode: null }
    case "data":
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(variation)) {
        throw new Error("data purchases require a variationCode")
      }
      return { product, network, recipient, variationCode: variation }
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

function knownProduct(product: Product): Product {
  switch (product) {
    case "airtime":
    case "data":
      return product
    default: {
      const exhaustive: never = product
      throw new Error(`unsupported product: ${String(exhaustive)}`)
    }
  }
}

function knownNetwork(network: Network): Network {
  switch (network) {
    case "mtn":
    case "airtel":
    case "glo":
    case "etisalat":
      return network
    default: {
      const exhaustive: never = network
      throw new Error(`unsupported network: ${String(exhaustive)}`)
    }
  }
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
