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

/** About 79 minutes. Fiber will not refund a `Received` invoice when this ends. */
export const USABLE_HOLD_MS = FINAL_EXPIRY_DELTA_MS - TLC_SAFETY_MS

export function holdDeadline(receivedAt: Date): Date {
  return new Date(receivedAt.getTime() + USABLE_HOLD_MS)
}
