export const PRICE_ERROR_CODES = [
  "invalid",
  "divergence",
  "stale",
  "upstream",
] as const

export type PriceErrorCode = (typeof PRICE_ERROR_CODES)[number]

export class PriceError extends Error {
  readonly code: PriceErrorCode

  constructor(message: string, code: PriceErrorCode) {
    super(message)
    this.name = "PriceError"
    this.code = code
  }
}
