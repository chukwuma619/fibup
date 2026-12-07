import { DEFAULT_SPREAD, SHANNONS_PER_CKB } from "./types.js"

/** NGN per CKB is scaled to 8 decimal places before the division. */
const RATE_SCALE = 100_000_000n
/** Spread is rounded to the nearest basis point. 2% is 200. */
const SPREAD_SCALE = 10_000n

/**
 * Shannon count for a naira amount.
 *
 * `ngnPerCkb` is rounded to 8 decimal places (`RATE_SCALE`). `spread` is
 * rounded to basis points (`SPREAD_SCALE`). For positive integers:
 *
 * ```
 * ceil(
 *   (amountNgn + feeNgn) * SHANNONS_PER_CKB * (SPREAD_SCALE + spreadBps) * RATE_SCALE
 *   / (ngnPerCkbScaled * SPREAD_SCALE)
 * )
 * ```
 *
 * `ceil(n / d)` is `(n + d - 1) / d`. This stays on BigInt so the ₦1000
 * fixture does not depend on `Math.ceil` of a float.
 */
export function shannonsForNgn(
  amountNgn: number,
  feeNgn: number,
  ngnPerCkb: number,
  spread: number = DEFAULT_SPREAD
): bigint {
  assertQuoteInput(amountNgn, feeNgn, spread)
  if (!Number.isFinite(ngnPerCkb) || ngnPerCkb <= 0) {
    throw new Error("ngnPerCkb must be a positive finite number")
  }

  const ngnPerCkbScaled = scaleRate(ngnPerCkb)
  const spreadBps = scaleSpread(spread)
  const totalNgn = BigInt(amountNgn + feeNgn)
  const numerator =
    totalNgn * SHANNONS_PER_CKB * (SPREAD_SCALE + spreadBps) * RATE_SCALE
  const denominator = ngnPerCkbScaled * SPREAD_SCALE
  return ceilDiv(numerator, denominator)
}

/** 1% of the amount, floored to a whole naira. Not included unless the caller passes it as `feeNgn`. */
export function defaultFeeNgn(amountNgn: number): number {
  if (!Number.isSafeInteger(amountNgn) || amountNgn < 0) {
    throw new Error("amountNgn must be a non-negative integer")
  }
  return Math.floor(amountNgn * 0.01)
}

/** Relative gap of `other` against `base`: `abs(base - other) / base`. */
export function pctDiff(base: number, other: number): number {
  return Math.abs(base - other) / base
}

export function assertQuoteInput(
  amountNgn: number,
  feeNgn: number,
  spread: number
): void {
  if (!Number.isSafeInteger(amountNgn) || amountNgn <= 0) {
    throw new Error("amountNgn must be a positive integer")
  }
  if (!Number.isSafeInteger(feeNgn) || feeNgn < 0) {
    throw new Error("feeNgn must be a non-negative integer")
  }
  if (!Number.isSafeInteger(amountNgn + feeNgn)) {
    throw new Error("amountNgn + feeNgn exceeds a safe integer")
  }
  if (!Number.isFinite(spread) || spread < 0 || spread > 0.2) {
    throw new Error("spread must be between 0 and 0.2")
  }
}

function scaleRate(ngnPerCkb: number): bigint {
  const scaled = Math.round(ngnPerCkb * Number(RATE_SCALE))
  if (!Number.isSafeInteger(scaled) || scaled <= 0) {
    throw new Error("ngnPerCkb cannot be represented at 8 decimal places")
  }
  return BigInt(scaled)
}

function scaleSpread(spread: number): bigint {
  const bps = Math.round(spread * Number(SPREAD_SCALE))
  if (!Number.isSafeInteger(bps) || bps < 0) {
    throw new Error("spread cannot be represented in basis points")
  }
  return BigInt(bps)
}

function ceilDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator - 1n) / denominator
}
