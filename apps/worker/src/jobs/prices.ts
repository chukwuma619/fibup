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

export type PriceRefresh = "cached" | "stored" | "stale"

/**
 * Writes a verified tick when the newest one is at least 60 seconds old.
 * A failed poll keeps the previous tick. Quoting stops once that tick is
 * older than 5 minutes; this function does not throw for that.
 */
export async function refreshPrice(input: {
  apiKey: string
  fetchImpl?: PriceFetch
  now?: Date
}): Promise<PriceRefresh> {
  const now = input.now ?? new Date()
  const latest = await latestPriceTick()
  if (latest !== null && !shouldRefetchPrice(latest.fetchedAt, now)) {
    return "cached"
  }

  try {
    const tick = await fetchVerifiedTick({
      apiKey: input.apiKey,
      fetchImpl: input.fetchImpl,
      now,
    })
    await insertPriceTick(tick)
    return "stored"
  } catch (error) {
    if (!(error instanceof PriceError) && !(error instanceof TypeError)) {
      throw error
    }
    const fresh = await freshPriceTick(now)
    return fresh === null ? "stale" : "cached"
  }
}
