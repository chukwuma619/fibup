import { bytesToHex, isHash256, toFiberHex } from "./hex.ts"
import { paymentHash, type FiberHashAlgorithm } from "./hash.ts"
import {
  FiberClient,
  type CreatedInvoice,
  type NewInvoiceParams,
} from "./rpc.ts"
import {
  FINAL_EXPIRY_DELTA_MS,
  INVOICE_EXPIRY_SECONDS,
  MAX_FINAL_EXPIRY_DELTA_MS,
  MIN_FINAL_EXPIRY_DELTA_MS,
  type FiberCurrency,
} from "./types.ts"

const MAX_DESCRIPTION_LENGTH = 639

export type HoldInvoiceInput = {
  amountShannons: bigint
  preimage: Uint8Array
  currency?: FiberCurrency
  description?: string
  hashAlgorithm?: FiberHashAlgorithm
  expirySeconds?: number
  finalExpiryDeltaMs?: number
}

export type HoldInvoice = CreatedInvoice & {
  preimage: Uint8Array
  hashAlgorithm: FiberHashAlgorithm
}

export function buildHoldInvoiceParams(
  input: HoldInvoiceInput
): NewInvoiceParams {
  if (input.amountShannons <= 0n) {
    throw new Error("hold invoice amount must be positive")
  }
  if (input.preimage.length !== 32) {
    throw new Error("preimage must be 32 bytes")
  }

  const expirySeconds = input.expirySeconds ?? INVOICE_EXPIRY_SECONDS
  const finalExpiryDeltaMs = input.finalExpiryDeltaMs ?? FINAL_EXPIRY_DELTA_MS
  if (!Number.isSafeInteger(expirySeconds) || expirySeconds <= 0) {
    throw new Error("invoice expiry must be a positive number of seconds")
  }
  if (
    !Number.isSafeInteger(finalExpiryDeltaMs) ||
    finalExpiryDeltaMs < MIN_FINAL_EXPIRY_DELTA_MS ||
    finalExpiryDeltaMs > MAX_FINAL_EXPIRY_DELTA_MS
  ) {
    throw new Error(
      `final_expiry_delta must be between ${MIN_FINAL_EXPIRY_DELTA_MS} and ${MAX_FINAL_EXPIRY_DELTA_MS} ms`
    )
  }

  const algorithm = input.hashAlgorithm ?? "ckb_hash"
  const hash = paymentHash(input.preimage, algorithm)
  const params: NewInvoiceParams = {
    amount: toFiberHex(input.amountShannons),
    currency: input.currency ?? "Fibt",
    payment_hash: hash,
    expiry: toFiberHex(BigInt(expirySeconds)),
    final_expiry_delta: toFiberHex(BigInt(finalExpiryDeltaMs)),
    hash_algorithm: algorithm,
  }
  if (input.description !== undefined) {
    const description = input.description.trim()
    const descriptionBytes = new TextEncoder().encode(description).length
    if (description.length === 0 || descriptionBytes > MAX_DESCRIPTION_LENGTH) {
      throw new Error(
        `description must be 1-${MAX_DESCRIPTION_LENGTH} UTF-8 bytes`
      )
    }
    params.description = description
  }
  return params
}

export async function newHoldInvoice(
  client: FiberClient,
  input: HoldInvoiceInput
): Promise<HoldInvoice> {
  const params = buildHoldInvoiceParams(input)
  const created = await client.newInvoice(params)
  if (created.paymentHash.toLowerCase() !== params.payment_hash) {
    throw new Error(
      "node returned a payment hash that does not match the preimage"
    )
  }
  if (created.amountShannons !== input.amountShannons) {
    throw new Error("node returned a different invoice amount")
  }
  return {
    ...created,
    paymentHash: params.payment_hash,
    preimage: input.preimage,
    hashAlgorithm: params.hash_algorithm,
  }
}

export async function settleHoldInvoice(
  client: FiberClient,
  input: {
    paymentHash: string
    preimage: Uint8Array
    hashAlgorithm: FiberHashAlgorithm
  }
): Promise<void> {
  const expectedHash = input.paymentHash.trim().toLowerCase()
  if (!isHash256(expectedHash)) {
    throw new Error("payment hash must be a 32-byte 0x-prefixed hash")
  }
  const actualHash = paymentHash(input.preimage, input.hashAlgorithm)
  if (actualHash !== expectedHash) {
    throw new Error("preimage does not match the payment hash")
  }
  await client.settleInvoice(expectedHash, bytesToHex(input.preimage))
}
