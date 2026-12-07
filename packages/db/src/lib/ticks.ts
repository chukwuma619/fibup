import { desc, gte } from "drizzle-orm"

import { db } from "../index.ts"
import { toPriceTick } from "./utils.ts"
import { priceTicks } from "../schema.ts"
import type { NewPriceTick, PriceTick } from "./types.ts"

export async function insertPriceTick(input: NewPriceTick): Promise<PriceTick> {
  const rows = await db
    .insert(priceTicks)
    .values({
      coingeckoUsd: input.coingeckoUsd,
      coingeckoNgn: input.coingeckoNgn,
      binanceCkbUsdt: input.binanceCkbUsdt,
      impliedBinanceNgn: input.impliedBinanceNgn,
      fetchedAt: input.fetchedAt,
    })
    .returning()
  const row = rows[0]
  if (row === undefined) {
    throw new Error("price tick insert returned no row")
  }
  return toPriceTick(row)
}

export async function latestPriceTick(
  notBefore?: Date
): Promise<PriceTick | null> {
  const rows =
    notBefore === undefined
      ? await db
          .select()
          .from(priceTicks)
          .orderBy(desc(priceTicks.fetchedAt), desc(priceTicks.id))
          .limit(1)
      : await datedTicks(notBefore)
  const row = rows[0]
  return row === undefined ? null : toPriceTick(row)
}

async function datedTicks(notBefore: Date) {
  return db
    .select()
    .from(priceTicks)
    .where(gte(priceTicks.fetchedAt, notBefore))
    .orderBy(desc(priceTicks.fetchedAt), desc(priceTicks.id))
    .limit(1)
}

