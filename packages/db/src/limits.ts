/** Single top-up cap in USD cents ($150.00). Large enough for a household bill, small enough that one order cannot drain the provider float. */
export const MAX_ORDER_AMOUNT_USD_CENTS = 15_000
/** Convenience major-unit representation of the single top-up cap. */
export const MAX_ORDER_AMOUNT_USD = MAX_ORDER_AMOUNT_USD_CENTS / 100

/** Active pre-capture open payments per signed-in or guest session (`reconciling` orders do not block new holds). */
export const MAX_OPEN_HOLDS_PER_PAYER = 3

/** One active open payment per recipient per payer session. */
export const MAX_OPEN_HOLDS_PER_RECIPIENT = 1

/** Keyless HTTP 402 and session-less checkout share this bucket. */
export const MAX_OPEN_ANONYMOUS_HOLDS = 10

/** Per-payer cap for hosted testnet demo wallet requests per 10-minute window. */
export const DEMO_PAY_MAX_PER_PAYER = 5

/** Active pre-capture statuses that hold Fiber/provider slots and block duplicate holds. */
export const ACTIVE_HOLD_STATUSES = [
  "creating_invoice",
  "awaiting_payment",
  "purchasing",
  "settling",
  "refunding",
] as const

export const OPEN_HOLD_STATUSES = [
  ...ACTIVE_HOLD_STATUSES,
  "reconciling",
] as const
