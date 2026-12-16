import { verifyTick, type PriceSources } from "@workspace/pricing"

import { getDb } from "../client.ts"
import { requiredRow, toPriceTick } from "../mappers.ts"
import { priceTicks } from "../schema/index.ts"
import type { PriceTick } from "../types.ts"

export { freshPriceTick, latestPriceTick } from "../web/ticks.ts"

export async function insertPriceTick(
  sources: PriceSources
): Promise<PriceTick> {
  const verified = verifyTick(sources)
  const rows = await getDb()
    .insert(priceTicks)
    .values({
      coingeckoUsd: verified.coingeckoUsd,
      coingeckoNgn: verified.coingeckoNgn,
      coingeckoGhs: verified.coingeckoGhs,
      coingeckoKes: verified.coingeckoKes,
      coingeckoGbp: verified.coingeckoGbp,
      coingeckoEur: verified.coingeckoEur,
      binanceCkbUsdt: verified.binanceCkbUsdt,
      impliedBinanceNgn: verified.impliedBinanceNgn,
      fetchedAt: verified.fetchedAt,
    })
    .returning()
  return toPriceTick(requiredRow(rows[0], "price tick insert returned no row"))
}
