/** Buyer pays this fraction extra, in naira, on top of the airtime amount. */
export const QUOTE_SPREAD = 0.02

/** Commercial quote lock. Fiber does not enforce it. */
export const QUOTE_TTL_MS = 10 * 60 * 1000

/**
 * Skip refetching while a verified tick is younger than this.
 * The worker owns the cache; this package does not store ticks.
 */
export const PRICE_CACHE_MS = 60 * 1000

/**
 * A quote can keep using the last cached tick for this long.
 * The worker still tries to refresh every minute; this only stops
 * checkout from going blank when CoinGecko is down.
 */
export const MAX_TICK_AGE_MS = 7 * 24 * 60 * 60 * 1000

/** Small clock-skew allowance between worker and web clocks. */
export const MAX_CLOCK_SKEW_MS = 5 * 1000

/** Reject when CoinGecko CKB/USD and Binance CKBUSDT differ by more than this. */
export const MAX_DIVERGENCE = 0.05

export const SHANNONS_PER_CKB = 100_000_000n

export const RATE_LABEL = "mainnet" as const

export type RateLabel = typeof RATE_LABEL

export type PriceSources = {
  coingeckoUsd: number
  coingeckoNgn: number
  binanceCkbUsdt: number
  fetchedAt: Date
}

/**
 * A tick that passed the 5% cross-check.
 * `ngnPerCkb` is the CoinGecko naira rate. Testnet CKB has no market price,
 * so every tick is this mainnet rate.
 */
export type VerifiedTick = PriceSources & {
  impliedBinanceNgn: number
  ngnPerCkb: number
  rateLabel: RateLabel
}

export type CommercialQuote = {
  amountNgn: number
  feeNgn: number
  spread: number
  ngnPerCkb: number
  amountShannons: bigint
  quotedAt: Date
  quoteExpiresAt: Date
  rateLabel: RateLabel
}
