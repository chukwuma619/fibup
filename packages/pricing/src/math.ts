import { PriceError } from "./errors.ts"
import {
  FALLBACK_UNITS_PER_USD,
  MAX_CLOCK_SKEW_MS,
  MAX_DIVERGENCE,
  MAX_TICK_AGE_MS,
  PRICE_CACHE_MS,
  QUOTE_SPREAD,
  QUOTE_TTL_MS,
  RATE_LABEL,
  SHANNONS_PER_CKB,
  type CommercialQuote,
  type CurrencyQuote,
  type LiveRates,
  type MinorCurrencyQuote,
  type PriceSources,
  type PricingCurrency,
  type VerifiedTick,
} from "./types.ts"

const RATE_SCALE = 100_000_000n
const BPS_DENOMINATOR = 10_000
const DIVERGENCE_DENOMINATOR = 100n
const DIVERGENCE_NUMERATOR = BigInt(Math.round(MAX_DIVERGENCE * 100))

const IMPLIED_USD_BOUNDS = {
  NGN: { min: 100, max: 10_000 },
  GHS: { min: 1, max: 200 },
  KES: { min: 10, max: 1_000 },
  GBP: { min: 0.2, max: 5 },
  EUR: { min: 0.2, max: 5 },
} as const

function resolveSecondaryRate(
  value: number | undefined,
  usd: number,
  currency: Exclude<PricingCurrency, "USD">,
  label: string
): number {
  if (value === undefined) {
    return usd * FALLBACK_UNITS_PER_USD[currency]
  }
  scaleRate(value, label)
  const impliedPerUsd = value / usd
  const bounds = IMPLIED_USD_BOUNDS[currency]
  if (
    !Number.isFinite(impliedPerUsd) ||
    impliedPerUsd < bounds.min ||
    impliedPerUsd > bounds.max
  ) {
    throw new PriceError(
      `CoinGecko ${currency}/USD implied rate is outside sanity bounds`,
      "divergence"
    )
  }
  return value
}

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
  const coingeckoNgn = resolveSecondaryRate(
    sources.coingeckoNgn,
    sources.coingeckoUsd,
    "NGN",
    "coingeckoNgn"
  )
  const coingeckoGhs = resolveSecondaryRate(
    sources.coingeckoGhs,
    sources.coingeckoUsd,
    "GHS",
    "coingeckoGhs"
  )
  const coingeckoKes = resolveSecondaryRate(
    sources.coingeckoKes,
    sources.coingeckoUsd,
    "KES",
    "coingeckoKes"
  )
  const coingeckoGbp = resolveSecondaryRate(
    sources.coingeckoGbp,
    sources.coingeckoUsd,
    "GBP",
    "coingeckoGbp"
  )
  const coingeckoEur = resolveSecondaryRate(
    sources.coingeckoEur,
    sources.coingeckoUsd,
    "EUR",
    "coingeckoEur"
  )

  const implied = (binance * ngn + usd / 2n) / usd
  return {
    coingeckoUsd: sources.coingeckoUsd,
    coingeckoNgn,
    coingeckoGhs,
    coingeckoKes,
    coingeckoGbp,
    coingeckoEur,
    binanceCkbUsdt: sources.binanceCkbUsdt,
    impliedBinanceNgn: Number(implied) / 1e8,
    fetchedAt,
    ngnPerCkb: coingeckoNgn,
    rateLabel: RATE_LABEL,
  }
}

export function ratesFromTick(
  tick: Pick<
    VerifiedTick,
    | "coingeckoUsd"
    | "coingeckoNgn"
    | "coingeckoGhs"
    | "coingeckoKes"
    | "coingeckoGbp"
    | "coingeckoEur"
  >
): LiveRates {
  return {
    USD: tick.coingeckoUsd,
    NGN: tick.coingeckoNgn,
    GHS: tick.coingeckoGhs,
    KES: tick.coingeckoKes,
    GBP: tick.coingeckoGbp,
    EUR: tick.coingeckoEur,
  }
}

export function rateForCurrency(
  tick: Pick<
    VerifiedTick,
    | "coingeckoUsd"
    | "coingeckoNgn"
    | "coingeckoGhs"
    | "coingeckoKes"
    | "coingeckoGbp"
    | "coingeckoEur"
  >,
  currency: PricingCurrency
): number {
  switch (currency) {
    case "USD":
      return tick.coingeckoUsd
    case "NGN":
      return tick.coingeckoNgn
    case "GHS":
      return tick.coingeckoGhs
    case "KES":
      return tick.coingeckoKes
    case "GBP":
      return tick.coingeckoGbp
    case "EUR":
      return tick.coingeckoEur
    default: {
      const unreachable: never = currency
      throw new PriceError(
        `unsupported currency: ${String(unreachable)}`,
        "invalid"
      )
    }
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

export function lockCurrencyQuote(input: {
  amount: number
  currency: PricingCurrency
  tick: PriceSources
  quotedAt?: Date
  spread?: number
}): CurrencyQuote {
  if (input.currency === "NGN") {
    const ngnQuote = lockQuote({
      amountNgn: input.amount,
      tick: input.tick,
      quotedAt: input.quotedAt,
      spread: input.spread,
    })
    return {
      ...ngnQuote,
      currency: "NGN",
      amount: ngnQuote.amountNgn,
      fee: ngnQuote.feeNgn,
      fiatPerCkb: ngnQuote.ngnPerCkb,
    }
  }

  const tick = verifyTick(input.tick)
  const quotedAt = validDate(input.quotedAt ?? new Date(), "quotedAt")
  assertTickFresh(tick.fetchedAt, quotedAt)
  const spread = input.spread ?? QUOTE_SPREAD
  const bps = spreadBasisPoints(spread)
  const principal = BigInt(wholeAmount(input.amount))
  const fiatPerCkb = rateForCurrency(tick, input.currency)
  const scaledFiatRate = scaleRate(fiatPerCkb, `${input.currency}PerCkb`)
  const amountShannons = ceilingDiv(
    principal * BigInt(BPS_DENOMINATOR + bps) * SHANNONS_PER_CKB * RATE_SCALE,
    BigInt(BPS_DENOMINATOR) * scaledFiatRate
  )
  const amountNgn = Math.max(
    1,
    Math.round(input.amount * (tick.coingeckoNgn / fiatPerCkb))
  )
  const feeNgn = Number(
    ceilingDiv(BigInt(amountNgn) * BigInt(bps), BigInt(BPS_DENOMINATOR))
  )
  const fee = Math.round(input.amount * (bps / BPS_DENOMINATOR))
  return {
    currency: input.currency,
    amount: input.amount,
    fee,
    amountNgn,
    feeNgn,
    spread: bps / BPS_DENOMINATOR,
    ngnPerCkb: tick.ngnPerCkb,
    fiatPerCkb,
    amountShannons,
    quotedAt,
    quoteExpiresAt: new Date(quotedAt.getTime() + QUOTE_TTL_MS),
    rateLabel: RATE_LABEL,
  }
}

/** Convert a major-unit currency amount (at most 2 decimal places) to integer minor units (kobo, pesewas, cents, pence). */
export function toMinorUnits(major: number): number {
  if (typeof major !== "number" || !Number.isFinite(major) || major <= 0) {
    throw new PriceError("amount must be a positive finite number", "invalid")
  }
  const scaled = major * 100
  const minor = Math.round(scaled)
  if (Math.abs(scaled - minor) > 1e-6) {
    throw new PriceError("amount must have at most 2 decimal places", "invalid")
  }
  if (!Number.isSafeInteger(minor) || minor <= 0) {
    throw new PriceError("amount is outside the supported range", "invalid")
  }
  return minor
}

/** Convert integer minor units back to a major-unit number. */
export function fromMinorUnits(minor: number): number {
  if (!Number.isSafeInteger(minor) || minor < 0) {
    throw new PriceError(
      "minor amount must be a non-negative integer",
      "invalid"
    )
  }
  return minor / 100
}

/** Lock a commercial quote in exact integer minor units (no float fee drift). */
export function lockMinorQuote(input: {
  amountMinor: number
  currency: PricingCurrency
  tick: PriceSources
  quotedAt?: Date
  spread?: number
}): MinorCurrencyQuote {
  const tick = verifyTick(input.tick)
  const quotedAt = validDate(input.quotedAt ?? new Date(), "quotedAt")
  assertTickFresh(tick.fetchedAt, quotedAt)
  const spread = input.spread ?? QUOTE_SPREAD
  const bps = spreadBasisPoints(spread)
  const principalMinor = BigInt(positiveMinor(input.amountMinor))
  const feeMinorBig = ceilingDiv(
    principalMinor * BigInt(bps),
    BigInt(BPS_DENOMINATOR)
  )
  const totalMinor = principalMinor + feeMinorBig
  const fiatPerCkb = rateForCurrency(tick, input.currency)
  const scaledFiatRate = scaleRate(fiatPerCkb, `${input.currency}PerCkb`)
  const amountShannons = ceilingDiv(
    totalMinor * SHANNONS_PER_CKB * RATE_SCALE,
    100n * scaledFiatRate
  )
  const amountUsdCents =
    input.currency === "USD"
      ? input.amountMinor
      : Math.max(
          1,
          Math.round(input.amountMinor * (tick.coingeckoUsd / fiatPerCkb))
        )
  return {
    currency: input.currency,
    amountMinor: input.amountMinor,
    feeMinor: Number(feeMinorBig),
    amountUsdCents,
    fiatPerCkb,
    spread: bps / BPS_DENOMINATOR,
    usdPerCkb: tick.coingeckoUsd,
    amountShannons,
    quotedAt,
    quoteExpiresAt: new Date(quotedAt.getTime() + QUOTE_TTL_MS),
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

function positiveMinor(amountMinor: number): number {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new PriceError("amountMinor must be a positive integer", "invalid")
  }
  return amountMinor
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

function wholeAmount(amount: number): number {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new PriceError(
      "amount must be a positive whole number in the face currency",
      "invalid"
    )
  }
  return amount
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
