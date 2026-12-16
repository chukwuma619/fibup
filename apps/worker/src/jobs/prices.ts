import {
  freshPriceTick,
  insertPriceTick,
  latestPriceTick,
} from "@workspace/db/worker"
import {
  fetchVerifiedTick,
  PRICE_CACHE_MS,
  PriceError,
  shouldRefetchPrice,
  type PriceFetch,
} from "@workspace/pricing"

import {
  nextRefreshBackoffAt,
  type RefreshScheduleState,
} from "../lib/backoff.ts"

type PriceRefreshStatus = "cached" | "stored" | "stale"

export type PriceRefreshResult = {
  status: PriceRefreshStatus
  error?: string
}

/**
 * Writes a verified tick when the newest one is at least 60 seconds old.
 * A failed poll keeps the previous tick and backs off when `state` is provided.
 * Quoting stops once that tick is older than the cached quote window; this
 * function returns `stale` with the error message on failed attempts.
 */
export async function refreshPrice(
  input: {
    apiKey?: string
    fetchImpl?: PriceFetch
    now?: Date
    state?: RefreshScheduleState
  } = {}
): Promise<PriceRefreshResult> {
  const now = input.now ?? new Date()
  const nowMs = now.getTime()
  const { state } = input
  if (state !== undefined && nowMs < state.nextRefreshAtMs) {
    return { status: "cached" }
  }

  const latest = await latestPriceTick()
  if (latest !== null && !shouldRefetchPrice(latest.fetchedAt, now)) {
    if (state !== undefined) {
      state.consecutiveFailures = 0
      state.nextRefreshAtMs = latest.fetchedAt.getTime() + PRICE_CACHE_MS
    }
    return { status: "cached" }
  }

  try {
    const tick = await fetchVerifiedTick({
      apiKey: input.apiKey,
      fetchImpl: input.fetchImpl,
      now,
    })
    await insertPriceTick(tick)
    if (state !== undefined) {
      state.consecutiveFailures = 0
      state.nextRefreshAtMs = tick.fetchedAt.getTime() + PRICE_CACHE_MS
    }
    return { status: "stored" }
  } catch (error) {
    if (
      !(error instanceof PriceError) &&
      !(error instanceof TypeError) &&
      !(error instanceof DOMException)
    ) {
      throw error
    }
    if (state !== undefined) {
      state.consecutiveFailures += 1
      state.nextRefreshAtMs = nextRefreshBackoffAt(
        state.consecutiveFailures,
        now
      ).getTime()
    }
    const message = error instanceof Error ? error.message : "price poll failed"
    const fresh = await freshPriceTick(now)
    return fresh === null
      ? { status: "stale", error: message }
      : { status: "cached", error: message }
  }
}
