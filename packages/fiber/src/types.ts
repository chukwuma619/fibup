export type FiberHex = `0x${string}`

export type FiberCurrency = "Fibb" | "Fibt" | "Fibd"

export type FiberHashAlgorithm = "ckb_hash" | "sha256"

export type FiberInvoiceStatus =
  "Open" | "Received" | "Paid" | "Expired" | "Cancelled"

export type NewInvoiceParams = {
  amount: FiberHex
  currency: FiberCurrency
  description?: string
  payment_preimage?: FiberHex
  payment_hash?: FiberHex
  expiry?: FiberHex
  fallback_address?: string
  final_expiry_delta?: FiberHex
  udt_type_script?: unknown
  hash_algorithm?: FiberHashAlgorithm
  allow_mpp?: boolean
  allow_trampoline_routing?: boolean
}

export type InvoiceResult = {
  invoice_address: string
  invoice: {
    currency: FiberCurrency
    amount?: FiberHex
    signature?: string
    data: {
      timestamp: FiberHex
      payment_hash: FiberHex
      attrs: unknown[]
    }
  }
}

export type GetInvoiceParams = {
  payment_hash: FiberHex
  tenant_id?: string
}

export type GetInvoiceResult = InvoiceResult & {
  status: FiberInvoiceStatus
}

export type SettleInvoiceParams = {
  payment_hash: FiberHex
  payment_preimage: FiberHex
}

export type CancelInvoiceParams = {
  payment_hash: FiberHex
}

/** Pay-and-deliver budget. Invoice expiry is in seconds. */
export const INVOICE_EXPIRY_SECONDS = 4500

/** Four hours, in milliseconds. Leaves about 79 minutes of usable hold. */
export const FINAL_EXPIRY_DELTA_MS = 14_400_000

/**
 * Release-build minimum TLC expiry delta (160 minutes).
 * The Fiber RPC README's "16 hours" minimum is stale.
 */
export const MIN_FINAL_EXPIRY_DELTA_MS = 9_600_000
