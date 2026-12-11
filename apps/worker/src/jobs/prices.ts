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

/**
 * Writes a verified tick when the newest one is at least 60 seconds old.
 * A failed poll keeps the previous tick. Quoting stops once that tick is
 * older than the cached quote window; this function returns `stale` with the error message.
 */
export async function refreshPrice(input: {
  apiKey: string
  fetchImpl?: PriceFetch
  now?: Date
}): Promise<PriceRefreshResult> {
  const now = input.now ?? new Date()
  const latest = await latestPriceTick()
  if (latest !== null && !shouldRefetchPrice(latest.fetchedAt, now)) {
    return { status: "cached" }
  }

  try {
    const tick = await fetchVerifiedTick({
      apiKey: input.apiKey,
      fetchImpl: input.fetchImpl,
      now,
    })
    await insertPriceTick(tick)
    return { status: "stored" }
  } catch (error) {
    if (
      !(error instanceof PriceError) &&
      !(error instanceof TypeError) &&
      !(error instanceof DOMException)
    ) {
      throw error
    }
    const message = error instanceof Error ? error.message : "price poll failed"
    const fresh = await freshPriceTick(now)
    return fresh === null
      ? { status: "stale", error: message }
      : { status: "cached", error: message }
  }
}
