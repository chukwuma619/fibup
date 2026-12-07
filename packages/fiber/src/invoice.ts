import { isHash256, toFiberHex } from "./hex.js"
import type { FiberClient } from "./rpc.js"
import {
  FINAL_EXPIRY_DELTA_MS,
  INVOICE_EXPIRY_SECONDS,
  MIN_FINAL_EXPIRY_DELTA_MS,
} from "./types.js"
import type {
  FiberCurrency,
  FiberHashAlgorithm,
  FiberHex,
  InvoiceResult,
  NewInvoiceParams,
} from "./types.js"

export type HoldInvoiceInput = {
  amountShannons: bigint
  currency?: FiberCurrency
  description?: string
  paymentHash: FiberHex
  hashAlgorithm?: FiberHashAlgorithm
  expirySeconds?: number
  finalExpiryDeltaMs?: number
}

export function buildHoldInvoiceParams(
  input: HoldInvoiceInput
): NewInvoiceParams {
  assertNoPreimage(input)
  if (input.amountShannons <= 0n) {
    throw new Error("Hold invoice amount must be positive")
  }
  if (!isHash256(input.paymentHash)) {
    throw new Error("paymentHash must be a 32-byte 0x-prefixed hash")
  }

  const expirySeconds = input.expirySeconds ?? INVOICE_EXPIRY_SECONDS
  const finalExpiryDeltaMs = input.finalExpiryDeltaMs ?? FINAL_EXPIRY_DELTA_MS
  if (!Number.isSafeInteger(expirySeconds) || expirySeconds <= 0) {
    throw new Error("expirySeconds must be a positive integer")
  }
  if (
    !Number.isSafeInteger(finalExpiryDeltaMs) ||
    finalExpiryDeltaMs < MIN_FINAL_EXPIRY_DELTA_MS
  ) {
    throw new Error(
      `finalExpiryDeltaMs must be at least ${MIN_FINAL_EXPIRY_DELTA_MS}`
    )
  }

  const params: NewInvoiceParams = {
    amount: toFiberHex(input.amountShannons),
    currency: input.currency ?? "Fibt",
    payment_hash: input.paymentHash,
    expiry: toFiberHex(expirySeconds),
    final_expiry_delta: toFiberHex(finalExpiryDeltaMs),
    hash_algorithm: input.hashAlgorithm ?? "ckb_hash",
  }
  if (input.description !== undefined) {
    params.description = input.description
  }
  assertNoPreimage(params)
  return params
}

export async function newHoldInvoice(
  client: FiberClient,
  input: HoldInvoiceInput
): Promise<InvoiceResult> {
  const params = buildHoldInvoiceParams(input)
  const result = await client.newInvoice(params)
  const returned = result.invoice.data.payment_hash
  if (returned.toLowerCase() !== input.paymentHash.toLowerCase()) {
    throw new Error(
      "Node returned a payment_hash that does not match the hold invoice"
    )
  }
  return result
}

function assertNoPreimage(value: object): void {
  const record = value as { payment_preimage?: unknown }
  if (record.payment_preimage !== undefined) {
    throw new Error("Hold invoices must omit payment_preimage")
  }
}
