import {
  FINAL_EXPIRY_DELTA_MS,
  MIN_FINAL_EXPIRY_DELTA_MS,
} from "@workspace/fiber"

/**
 * A release node checks channels every minute and fails a held TLC once it is
 * inside two thirds of the default one-epoch commitment delay.
 */
const CHANNEL_CHECK_MS = 60_000

export const TLC_SAFETY_MS = MIN_FINAL_EXPIRY_DELTA_MS + CHANNEL_CHECK_MS

/** Buffer for clock skew, routing latency, polling lag, and settle RPC round-trip. */
export const TLC_SAFETY_BUFFER_MS = 20 * 60 * 1000

/** Maximum hold deadline that still leaves a 20-minute buffer before Fiber's safety window. */
export const MAX_SAFE_HOLD_MS =
  FINAL_EXPIRY_DELTA_MS - TLC_SAFETY_MS - TLC_SAFETY_BUFFER_MS

export const MIN_HOLD_DEADLINE_MS = 30_000

/** Buyer-friendly 5-minute default hold window for instant airtime/data top-ups. */
export const DEFAULT_HOLD_DEADLINE_MS = 5 * 60 * 1000

const SCHEDULED_DELIVERY_GRACE_MS = 10 * 60_000

export function holdDeadline(
  receivedAt: Date,
  windowMs: number = DEFAULT_HOLD_DEADLINE_MS
): Date {
  if (
    !Number.isSafeInteger(windowMs) ||
    windowMs < MIN_HOLD_DEADLINE_MS ||
    windowMs > MAX_SAFE_HOLD_MS
  ) {
    throw new Error(
      `hold deadline must be between ${MIN_HOLD_DEADLINE_MS} and ${MAX_SAFE_HOLD_MS} ms`
    )
  }
  return new Date(receivedAt.getTime() + windowMs)
}

export function receivedDeadline(
  deliverAt: Date | null,
  now: Date,
  windowMs: number = DEFAULT_HOLD_DEADLINE_MS
): Date {
  if (deliverAt === null) {
    return holdDeadline(now, windowMs)
  }
  const desired = deliverAt.getTime() + SCHEDULED_DELIVERY_GRACE_MS
  const safeMax = now.getTime() + MAX_SAFE_HOLD_MS
  const bounded = Math.max(now.getTime() + 60_000, Math.min(desired, safeMax))
  return new Date(bounded)
}
