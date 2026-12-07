export const FIBER_CURRENCIES = ["Fibb", "Fibt", "Fibd"] as const

export type FiberCurrency = (typeof FIBER_CURRENCIES)[number]

export const FIBER_INVOICE_STATUSES = [
  "Open",
  "Received",
  "Paid",
  "Cancelled",
  "Expired",
] as const

export type FiberInvoiceStatus = (typeof FIBER_INVOICE_STATUSES)[number]

export const FIBER_PAYMENT_STATUSES = [
  "Created",
  "Inflight",
  "Success",
  "Failed",
] as const

export type FiberPaymentStatus = (typeof FIBER_PAYMENT_STATUSES)[number]

/** Release-build minimum `final_expiry_delta`: two thirds of one epoch. */
export const MIN_FINAL_EXPIRY_DELTA_MS = 160 * 60 * 1000

/** Fiber rejects a final TLC expiry delta above 14 days. */
export const MAX_FINAL_EXPIRY_DELTA_MS = 14 * 24 * 60 * 60 * 1000

/**
 * Four hours. A release node drops a held TLC once it is inside the 160-minute
 * safety window, so this delta leaves about 79 minutes of usable hold.
 */
export const FINAL_EXPIRY_DELTA_MS = 4 * 60 * 60 * 1000

/**
 * How long the invoice can still be paid while it is `Open`.
 * A `Received` hold is not ended by this expiry.
 */
export const INVOICE_EXPIRY_SECONDS = 75 * 60

export function isFiberCurrency(value: string): value is FiberCurrency {
  switch (value) {
    case "Fibb":
    case "Fibt":
    case "Fibd":
      return true
    default:
      return false
  }
}

export function isFiberInvoiceStatus(
  value: string
): value is FiberInvoiceStatus {
  switch (value) {
    case "Open":
    case "Received":
    case "Paid":
    case "Cancelled":
    case "Expired":
      return true
    default:
      return false
  }
}

export function isFiberPaymentStatus(
  value: string
): value is FiberPaymentStatus {
  switch (value) {
    case "Created":
    case "Inflight":
    case "Success":
    case "Failed":
      return true
    default:
      return false
  }
}
