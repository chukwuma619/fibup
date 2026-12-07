export const SHANNONS_PER_CKB = 100_000_000n
export const DEFAULT_SPREAD = 0.02
export const QUOTE_TTL_MS = 600_000
export const PRICE_CACHE_TTL_MS = 60_000
export const PRICE_STALE_MS = 300_000
export const CROSS_CHECK_MAX_DIVERGENCE = 0.05

export type PriceTick = {
  coingeckoUsd: number
  coingeckoNgn: number
  binanceCkbUsdt: number
  impliedBinanceNgn: number
  fetchedAt: number
}

export type QuoteInput = {
  amountNgn: number
  feeNgn?: number
  spread?: number
  now?: number
}

export type Quote = {
  amountNgn: number
  feeNgn: number
  spread: number
  ngnPerCkb: number
  amountShannons: bigint
  pricedAt: string
  quoteExpiresAt: string
  quotedAtMainnetPrice: true
  sources: {
    coingeckoUsd: number
    coingeckoNgn: number
    binanceCkbUsdt: number
    impliedBinanceNgn: number
  }
}
