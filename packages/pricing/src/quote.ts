import { PricingUnavailable } from "./errors.js"
import { assertQuoteInput, pctDiff, shannonsForNgn } from "./math.js"
import {
  CROSS_CHECK_MAX_DIVERGENCE,
  DEFAULT_SPREAD,
  PRICE_CACHE_TTL_MS,
  PRICE_STALE_MS,
  QUOTE_TTL_MS,
} from "./types.js"
import type { PriceTick, Quote, QuoteInput } from "./types.js"

export const COINGECKO_PRICE_URL =
  "https://api.coingecko.com/api/v3/simple/price?ids=nervos-network&vs_currencies=usd,ngn"
export const BINANCE_CKBUSDT_URL =
  "https://api.binance.com/api/v3/ticker/price?symbol=CKBUSDT"

const FETCH_TIMEOUT_MS = 5_000

let cache: PriceTick | null = null

export async function quoteCkb(input: QuoteInput): Promise<Quote> {
  const amountNgn = input.amountNgn
  const feeNgn = input.feeNgn ?? 0
  const spread = input.spread ?? DEFAULT_SPREAD
  const now = input.now ?? Date.now()
  assertQuoteInput(amountNgn, feeNgn, spread)

  const tick = await loadTick(now)
  if (now - tick.fetchedAt > PRICE_STALE_MS) {
    throw new PricingUnavailable("CKB price is older than 5 minutes")
  }

  const impliedBinanceNgn = impliedNgn(tick)
  assertCrossCheck(tick.coingeckoNgn, impliedBinanceNgn)
  const pricedAtMs = now
  return {
    amountNgn,
    feeNgn,
    spread,
    ngnPerCkb: tick.coingeckoNgn,
    amountShannons: shannonsForNgn(
      amountNgn,
      feeNgn,
      tick.coingeckoNgn,
      spread
    ),
    pricedAt: new Date(pricedAtMs).toISOString(),
    quoteExpiresAt: new Date(pricedAtMs + QUOTE_TTL_MS).toISOString(),
    quotedAtMainnetPrice: true,
    sources: {
      coingeckoUsd: tick.coingeckoUsd,
      coingeckoNgn: tick.coingeckoNgn,
      binanceCkbUsdt: tick.binanceCkbUsdt,
      impliedBinanceNgn,
    },
  }
}

/** Test-only: replace or clear the module cache. Omit the tick to clear it. */
export function _resetPriceCacheForTests(next?: PriceTick): void {
  cache = next ?? null
}

async function loadTick(now: number): Promise<PriceTick> {
  if (cache && isCacheFresh(cache, now)) return cache

  try {
    const tick = await fetchTick(now)
    cache = tick
    return tick
  } catch (error) {
    if (error instanceof PricingUnavailable) throw error
    throw new PricingUnavailable("CKB price is unavailable", { cause: error })
  }
}

function isCacheFresh(tick: PriceTick, now: number): boolean {
  const age = now - tick.fetchedAt
  return age >= 0 && age < PRICE_CACHE_TTL_MS
}

async function fetchTick(now: number): Promise<PriceTick> {
  const [coingeckoBody, binanceBody] = await Promise.all([
    fetchJson(COINGECKO_PRICE_URL),
    fetchJson(BINANCE_CKBUSDT_URL),
  ])
  const coingecko = readCoinGecko(coingeckoBody)
  const binanceCkbUsdt = readBinance(binanceBody)
  const impliedBinanceNgn = impliedFromParts(
    coingecko.usd,
    coingecko.ngn,
    binanceCkbUsdt
  )
  assertCrossCheck(coingecko.ngn, impliedBinanceNgn)
  return {
    coingeckoUsd: coingecko.usd,
    coingeckoNgn: coingecko.ngn,
    binanceCkbUsdt,
    impliedBinanceNgn,
    fetchedAt: now,
  }
}

async function fetchJson(url: string): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
  } catch (error) {
    throw new PricingUnavailable(`Price request failed for ${url}`, {
      cause: error,
    })
  }

  if (!response.ok) {
    throw new PricingUnavailable(
      `Price request returned HTTP ${response.status} for ${url}`
    )
  }

  try {
    return (await response.json()) as unknown
  } catch (error) {
    throw new PricingUnavailable(`Price response was not JSON for ${url}`, {
      cause: error,
    })
  }
}

function readCoinGecko(body: unknown): { usd: number; ngn: number } {
  const root = asRecord(body, "CoinGecko price")
  const asset = asRecord(root["nervos-network"], "nervos-network price")
  return {
    usd: positiveNumber(asset.usd, "CoinGecko USD"),
    ngn: positiveNumber(asset.ngn, "CoinGecko NGN"),
  }
}

function readBinance(body: unknown): number {
  const ticker = asRecord(body, "Binance ticker")
  if (ticker.symbol !== undefined && ticker.symbol !== "CKBUSDT") {
    throw new PricingUnavailable("Binance ticker symbol was not CKBUSDT")
  }
  if (typeof ticker.price !== "string") {
    throw new PricingUnavailable("Binance ticker price is missing")
  }
  return positiveNumber(Number(ticker.price), "Binance CKBUSDT")
}

function impliedNgn(tick: PriceTick): number {
  return impliedFromParts(
    tick.coingeckoUsd,
    tick.coingeckoNgn,
    tick.binanceCkbUsdt
  )
}

function impliedFromParts(usd: number, ngn: number, ckbUsdt: number): number {
  const implied = ckbUsdt * (ngn / usd)
  if (!Number.isFinite(implied) || implied <= 0) {
    throw new PricingUnavailable("Implied Binance NGN rate is invalid")
  }
  return implied
}

function assertCrossCheck(coingeckoNgn: number, implied: number): void {
  if (pctDiff(coingeckoNgn, implied) > CROSS_CHECK_MAX_DIVERGENCE) {
    throw new PricingUnavailable(
      `CKB NGN rates diverged by more than 5% (coingecko=${coingeckoNgn}, binance=${implied})`
    )
  }
}

function positiveNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new PricingUnavailable(`Invalid ${label}`)
  }
  return value
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new PricingUnavailable(`Invalid ${label} payload`)
  }
  return value as Record<string, unknown>
}
