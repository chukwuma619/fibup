import { eq } from "drizzle-orm"

import { lockQuote } from "@workspace/pricing"
import { normalizeTarget, type ProviderName } from "@workspace/providers"

import { getDb } from "../client.ts"
import { OrderConflict } from "../errors.ts"
import { getOrderRow } from "../internal.ts"
import {
  capabilityTokenMatches,
  hashCapabilityToken,
  newCapabilityToken,
  requiredRow,
  toPriceTick,
  toPublicOrder,
} from "../mappers.ts"
import { orders, priceTicks } from "../schema/index.ts"
import type { NewOrder, PublicOrder } from "../types.ts"

export async function createOrder(
  input: NewOrder
): Promise<{ order: PublicOrder; capabilityToken: string }> {
  const target = normalizeTarget(input)
  const provider = knownProvider(input.provider)
  const now = input.now ?? new Date()
  const quotedAt = input.quotedAt ?? now
  if (quotedAt.getTime() > now.getTime()) {
    throw new OrderConflict("quotedAt cannot be in the future")
  }

  const ticks = await getDb()
    .select()
    .from(priceTicks)
    .where(eq(priceTicks.id, input.priceTickId))
    .limit(1)
  const tick = ticks[0]
  if (tick === undefined) {
    throw new OrderConflict("price tick does not exist")
  }
  const stored = toPriceTick(tick)
  const quote = lockQuote({
    amountNgn: input.amountNgn,
    tick: {
      coingeckoUsd: stored.coingeckoUsd,
      coingeckoNgn: stored.coingeckoNgn,
      binanceCkbUsdt: stored.binanceCkbUsdt,
      fetchedAt: stored.fetchedAt,
    },
    quotedAt,
  })

  const capabilityToken = newCapabilityToken()
  const rows = await getDb()
    .insert(orders)
    .values({
      capabilityTokenHash: hashCapabilityToken(capabilityToken),
      product: target.product,
      network: target.network,
      recipient: target.recipient,
      variationCode: target.variationCode ?? null,
      amountNgn: quote.amountNgn,
      feeNgn: quote.feeNgn,
      spread: quote.spread,
      ngnPerCkb: quote.ngnPerCkb,
      amountShannons: quote.amountShannons,
      priceTickId: stored.id,
      quotedAt: quote.quotedAt,
      quoteExpiresAt: quote.quoteExpiresAt,
      provider,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  const row = requiredRow(rows[0], "order insert returned no row")
  return { order: toPublicOrder(row), capabilityToken }
}

export async function readOrder(
  id: string,
  capabilityToken: string
): Promise<PublicOrder | null> {
  const row = await getOrderRow(id)
  if (row === null) return null
  if (!capabilityTokenMatches(capabilityToken, row.capabilityTokenHash)) {
    return null
  }
  return toPublicOrder(row)
}

function knownProvider(provider: ProviderName): ProviderName {
  switch (provider) {
    case "vtpass":
    case "mock":
      return provider
    default: {
      const exhaustive: never = provider
      throw new Error(`unsupported provider: ${String(exhaustive)}`)
    }
  }
}
