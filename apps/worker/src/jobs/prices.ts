import {
  freshPriceTick,
  insertPriceTick,
  latestPriceTick,
} from "@workspace/db/worker"
import {
  fetchVerifiedTick,
  PriceError,
  shouldRefetchPrice,
  type PriceFetch,
} from "@workspace/pricing"

export type PriceRefreshStatus = "cached" | "stored" | "stale"

export type PriceRefreshResult = {
  status: PriceRefreshStatus
  error?: string
}

const PRICE_RETRY_BASE_MS = 60_000
const PRICE_RETRY_MAX_MS = 300_000

let consecutiveFailures = 0
let lastAttemptMs: number | null = null
let nextRetryAtMs: number | null = null

export function resetPricePollBackoff(): void {
  consecutiveFailures = 0
  lastAttemptMs = null
  nextRetryAtMs = null
}

/**
 * Writes a verified tick when the newest one is at least 60 seconds old.
 * A failed poll keeps the previous tick and backs off (60s..300s) before retrying.
 * Quoting stops once that tick is older than the cached quote window; this function
 * returns `stale` with the error message on failed poll attempts.
 */
export async function refreshPrice(
  input: {
    apiKey?: string
    fetchImpl?: PriceFetch
    now?: Date
  } = {}
): Promise<PriceRefreshResult> {
  const now = input.now ?? new Date()
  const nowMs = now.getTime()
  const latest = await latestPriceTick()
  if (latest !== null && !shouldRefetchPrice(latest.fetchedAt, now)) {
    return { status: "cached" }
  }

  if (lastAttemptMs !== null && nowMs < lastAttemptMs) {
    resetPricePollBackoff()
  }

  if (nextRetryAtMs !== null && nowMs < nextRetryAtMs) {
    const fresh = await freshPriceTick(now)
    return { status: fresh === null ? "stale" : "cached" }
  }

  try {
    const tick = await fetchVerifiedTick({
      apiKey: input.apiKey,
      fetchImpl: input.fetchImpl,
      now,
    })
    await insertPriceTick(tick)
    consecutiveFailures = 0
    lastAttemptMs = nowMs
    nextRetryAtMs = null
    return { status: "stored" }
  } catch (error) {
    if (
      !(error instanceof PriceError) &&
      !(error instanceof TypeError) &&
      !(error instanceof DOMException)
    ) {
      throw error
    }
    consecutiveFailures += 1
    lastAttemptMs = nowMs
    const delay = Math.min(
      PRICE_RETRY_BASE_MS * 2 ** (consecutiveFailures - 1),
      PRICE_RETRY_MAX_MS
    )
    nextRetryAtMs = nowMs + delay
    const message = error instanceof Error ? error.message : "price poll failed"
    const fresh = await freshPriceTick(now)
    return fresh === null
      ? { status: "stale", error: message }
      : { status: "cached", error: message }
  }
}
