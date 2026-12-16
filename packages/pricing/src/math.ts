import { PriceError } from "./errors.ts"
import {
  MAX_CLOCK_SKEW_MS,
  MAX_DIVERGENCE,
  MAX_TICK_AGE_MS,
  PRICE_CACHE_MS,
  QUOTE_SPREAD,
  QUOTE_TTL_MS,
  RATE_LABEL,
  SHANNONS_PER_CKB,
  type CommercialQuote,
  type PriceSources,
  type VerifiedTick,
} from "./types.ts"

const RATE_SCALE = 100_000_000n
const BPS_DENOMINATOR = 10_000
const DIVERGENCE_DENOMINATOR = 100n
const DIVERGENCE_NUMERATOR = BigInt(Math.round(MAX_DIVERGENCE * 100))

const MIN_NGN_PER_USD = 100
const MAX_NGN_PER_USD = 10_000

export function verifyTick(sources: PriceSources): VerifiedTick {
  const fetchedAt = validDate(sources.fetchedAt, "fetchedAt")
  const usd = scaleRate(sources.coingeckoUsd, "coingeckoUsd")
  const ngn = scaleRate(sources.coingeckoNgn, "coingeckoNgn")
  const binance = scaleRate(sources.binanceCkbUsdt, "binanceCkbUsdt")
  if (ratesDiverge(usd, binance)) {
    throw new PriceError(
      "CoinGecko and Binance differ by more than 5%",
      "divergence"
    )
  }
  const impliedUsdNgn = sources.coingeckoNgn / sources.coingeckoUsd
  if (
    !Number.isFinite(impliedUsdNgn) ||
    impliedUsdNgn < MIN_NGN_PER_USD ||
    impliedUsdNgn > MAX_NGN_PER_USD
  ) {
    throw new PriceError(
      "CoinGecko NGN/USD implied rate is outside sanity bounds",
      "divergence"
    )
  }

  const implied = (binance * ngn + usd / 2n) / usd
  return {
    coingeckoUsd: sources.coingeckoUsd,
    coingeckoNgn: sources.coingeckoNgn,
    binanceCkbUsdt: sources.binanceCkbUsdt,
    impliedBinanceNgn: Number(implied) / 1e8,
    fetchedAt,
    ngnPerCkb: sources.coingeckoNgn,
    rateLabel: RATE_LABEL,
  }
}

export function lockQuote(input: {
  amountNgn: number
  tick: PriceSources
  quotedAt?: Date
  spread?: number
}): CommercialQuote {
  const tick = verifyTick(input.tick)
  const quotedAt = validDate(input.quotedAt ?? new Date(), "quotedAt")
  assertTickFresh(tick.fetchedAt, quotedAt)
  const spread = input.spread ?? QUOTE_SPREAD
  const bps = spreadBasisPoints(spread)
  const principal = BigInt(wholeNaira(input.amountNgn))
  const fee = ceilingDiv(principal * BigInt(bps), BigInt(BPS_DENOMINATOR))
  const total = principal + fee
  return {
    amountNgn: input.amountNgn,
    feeNgn: Number(fee),
    spread: bps / BPS_DENOMINATOR,
    ngnPerCkb: tick.ngnPerCkb,
    amountShannons: nairaToShannons(
      total,
      scaleRate(tick.ngnPerCkb, "ngnPerCkb")
    ),
    quotedAt,
    quoteExpiresAt: new Date(quotedAt.getTime() + QUOTE_TTL_MS),
    rateLabel: RATE_LABEL,
  }
}

/** True once a stored tick is old enough that the worker should poll again. */
export function shouldRefetchPrice(fetchedAt: Date, now: Date): boolean {
  const age =
    validDate(now, "now").getTime() -
    validDate(fetchedAt, "fetchedAt").getTime()
  if (!Number.isFinite(age) || age < 0) return true
  return age >= PRICE_CACHE_MS
}

function assertTickFresh(fetchedAt: Date, quotedAt: Date): void {
  const age = quotedAt.getTime() - fetchedAt.getTime()
  if (age < -MAX_CLOCK_SKEW_MS) {
    throw new PriceError("tick was fetched after the quote time", "invalid")
  }
  if (age > MAX_TICK_AGE_MS) {
    throw new PriceError("cached price tick is older than 7 days", "stale")
  }
}

function ratesDiverge(usd: bigint, binance: bigint): boolean {
  const diff = binance > usd ? binance - usd : usd - binance
  return diff * DIVERGENCE_DENOMINATOR > usd * DIVERGENCE_NUMERATOR
}

function nairaToShannons(totalNgn: bigint, ngnPerCkb: bigint): bigint {
  const numerator = totalNgn * SHANNONS_PER_CKB * RATE_SCALE
  return ceilingDiv(numerator, ngnPerCkb)
}

function ceilingDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator - 1n) / denominator
}

function scaleRate(value: number, label: string): bigint {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new PriceError(`${label} must be a positive finite number`, "invalid")
  }
  const scaled = Math.round(value * 1e8)
  if (!Number.isSafeInteger(scaled) || scaled <= 0) {
    throw new PriceError(`${label} is outside the supported range`, "invalid")
  }
  return BigInt(scaled)
}

function wholeNaira(amountNgn: number): number {
  if (!Number.isSafeInteger(amountNgn) || amountNgn <= 0) {
    throw new PriceError(
      "amountNgn must be a positive whole number of naira",
      "invalid"
    )
  }
  return amountNgn
}

function spreadBasisPoints(spread: number): number {
  if (!Number.isFinite(spread) || spread < 0 || spread >= 1) {
    throw new PriceError(
      "spread must be from 0 up to but not including 1",
      "invalid"
    )
  }
  const bps = Math.round(spread * BPS_DENOMINATOR)
  if (!Number.isSafeInteger(bps) || bps < 0 || bps >= BPS_DENOMINATOR) {
    throw new PriceError(
      "spread must be from 0 up to but not including 1",
      "invalid"
    )
  }
  if (spread > 0 && bps === 0) {
    throw new PriceError(
      "positive spread must be at least 0.0001 (1 bps)",
      "invalid"
    )
  }
  return bps
}

function validDate(value: Date, label: string): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new PriceError(`${label} must be a valid date`, "invalid")
  }
  return value
}
