import { eq } from "drizzle-orm"

import { lockQuote } from "@workspace/pricing"
import { normalizeTarget, type ProviderName } from "@workspace/providers"

import { getDb } from "../client.ts"
import { OrderConflict } from "../errors.ts"
import { notifyOrderEvent } from "../events.ts"
import { getOrderRow } from "../internal.ts"
import {
  capabilityTokenMatches,
  hashCapabilityToken,
  isUuid,
  newCapabilityToken,
  requiredRow,
  toPriceTick,
  toPublicOrder,
} from "../mappers.ts"
import { orders, priceTicks, type FiberAsset } from "../schema/index.ts"
import type { NewOrder, PublicOrder } from "../types.ts"

const MAX_ORDER_AMOUNT_NGN = 10_000_000

export async function createOrder(
  input: NewOrder
): Promise<{ order: PublicOrder; capabilityToken: string }> {
  const target = normalizeTarget(input)
  const provider = knownProvider(input.provider)
  const asset = knownAsset(input.asset ?? "CKB")
  if (input.amountNgn > MAX_ORDER_AMOUNT_NGN) {
    throw new OrderConflict("amountNgn exceeds the maximum order limit")
  }
  const now = input.now ?? new Date()
  const quotedAt = input.quotedAt ?? now
  if (quotedAt.getTime() > now.getTime()) {
    throw new OrderConflict("quotedAt cannot be in the future")
  }
  if (!isUuid(input.priceTickId)) {
    throw new OrderConflict("price tick does not exist")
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
  if (quote.quoteExpiresAt.getTime() <= now.getTime()) {
    throw new OrderConflict("quote has already expired")
  }

  const capabilityToken = newCapabilityToken()
  const rows = await getDb()
    .insert(orders)
    .values({
      capabilityTokenHash: hashCapabilityToken(capabilityToken),
      asset,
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
  await notifyOrderEvent({
    orderId: row.id,
    status: row.status,
    kind: "created",
  })
  return { order: toPublicOrder(row), capabilityToken }
}

export async function readOrder(
  id: string,
  capabilityToken: string
): Promise<PublicOrder | null> {
  if (!isUuid(id)) return null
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

function knownAsset(asset: FiberAsset): FiberAsset {
  switch (asset) {
    case "CKB":
    case "RUSD":
      return asset
    default: {
      const exhaustive: never = asset
      throw new Error(`unsupported fiber asset: ${String(exhaustive)}`)
    }
  }
}
