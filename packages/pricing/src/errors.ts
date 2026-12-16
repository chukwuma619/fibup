export type PriceErrorCode = "invalid" | "divergence" | "stale" | "upstream"

export class PriceError extends Error {
  readonly code: PriceErrorCode

  constructor(message: string, code: PriceErrorCode) {
    super(message)
    this.name = "PriceError"
    this.code = code
  }
}
