import { desc, gte } from "drizzle-orm"

import {
  MAX_TICK_AGE_MS,
  verifyTick,
  type PriceSources,
} from "@workspace/pricing"

import { getDb } from "../index.ts"
import { priceTicks } from "../schema.ts"
import type { PriceTick } from "./types.ts"
import { requiredRow, toPriceTick } from "./utils.ts"

export async function insertPriceTick(
  sources: PriceSources
): Promise<PriceTick> {
  const verified = verifyTick(sources)
  const rows = await getDb()
    .insert(priceTicks)
    .values({
      coingeckoUsd: verified.coingeckoUsd,
      coingeckoNgn: verified.coingeckoNgn,
      binanceCkbUsdt: verified.binanceCkbUsdt,
      impliedBinanceNgn: verified.impliedBinanceNgn,
      fetchedAt: verified.fetchedAt,
    })
    .returning()
  return toPriceTick(requiredRow(rows[0], "price tick insert returned no row"))
}

export async function latestPriceTick(
  notBefore?: Date
): Promise<PriceTick | null> {
  const rows =
    notBefore === undefined
      ? await getDb()
          .select()
          .from(priceTicks)
          .orderBy(desc(priceTicks.fetchedAt), desc(priceTicks.id))
          .limit(1)
      : await datedTicks(notBefore)
  const row = rows[0]
  return row === undefined ? null : toPriceTick(row)
}

/** The newest tick still inside the 5-minute quote window. */
export async function freshPriceTick(now: Date): Promise<PriceTick | null> {
  return latestPriceTick(new Date(now.getTime() - MAX_TICK_AGE_MS))
}

async function datedTicks(notBefore: Date) {
  return getDb()
    .select()
    .from(priceTicks)
    .where(gte(priceTicks.fetchedAt, notBefore))
    .orderBy(desc(priceTicks.fetchedAt), desc(priceTicks.id))
    .limit(1)
}
