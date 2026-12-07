export const PROVIDER_ERROR_CODES = [
  "invalid",
  "timeout",
  "no_response",
  "unexpected",
  "upstream",
] as const

export type ProviderErrorCode = (typeof PROVIDER_ERROR_CODES)[number]

export class ProviderError extends Error {
  readonly code: ProviderErrorCode

  constructor(message: string, code: ProviderErrorCode) {
    super(message)
    this.name = "ProviderError"
    this.code = code
  }
}
