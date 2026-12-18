import { randomBytes } from "node:crypto"

import { and, desc, eq, isNull } from "drizzle-orm"

import { isFiatCurrency, normalizeTarget } from "@workspace/providers"

import { getDb } from "../client.ts"
import { OrderConflict } from "../errors.ts"
import {
  isUuid,
  requiredRow,
  requiredText,
  toPayRequest,
  toPublicOrder,
} from "../mappers.ts"
import { publicOrderColumns } from "../order-columns.ts"
import { orders, payRequests } from "../schema/index.ts"
import type { NewPayRequest, PayRequest, PublicOrder } from "../types.ts"

export type PayRequestWithOrder = {
  request: PayRequest
  latestOrder: PublicOrder | null
}

export async function createPayRequest(
  input: NewPayRequest
): Promise<PayRequest> {
  const requesterName = requiredText(input.requesterName, "requesterName", 60)
  const note =
    input.note !== undefined && input.note.trim().length > 0
      ? requiredText(input.note, "note", 140)
      : null
  const target = normalizeTarget(input)
  if (!isFiatCurrency(input.currency)) {
    throw new OrderConflict("currency must be NGN, GHS, KES, GBP, EUR, or USD")
  }
  if (
    !Number.isSafeInteger(input.amountMinor) ||
    input.amountMinor <= 0 ||
    input.amountMinor > 100_000_000
  ) {
    throw new OrderConflict(
      "amountMinor must be a positive integer in minor currency units"
    )
  }
  const now = input.now ?? new Date()
  const slug = randomBytes(7).toString("base64url")
  const rows = await getDb()
    .insert(payRequests)
    .values({
      slug,
      creatorUserId: input.creatorUserId ?? null,
      requesterName,
      note,
      product: target.product,
      network: target.network,
      recipient: target.recipient,
      variationCode: target.variationCode ?? null,
      currency: input.currency,
      amountMinor: input.amountMinor,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  return toPayRequest(
    requiredRow(rows[0], "pay request insert returned no row")
  )
}

export type GetPayRequestOptions = {
  includeLatestOrder?: boolean
}

export async function getPayRequestBySlug(
  slug: string,
  options?: GetPayRequestOptions
): Promise<PayRequestWithOrder | null> {
  const clean = slug.trim()
  if (clean.length === 0 || clean.length > 64) return null
  const includeLatestOrder = options?.includeLatestOrder ?? true
  if (!includeLatestOrder) {
    const rows = await getDb()
      .select()
      .from(payRequests)
      .where(eq(payRequests.slug, clean))
      .limit(1)
    const row = rows[0]
    if (row === undefined) return null
    return { request: toPayRequest(row), latestOrder: null }
  }
  const rows = await getDb()
    .select({
      request: payRequests,
      latestOrder: publicOrderColumns,
    })
    .from(payRequests)
    .leftJoin(orders, eq(orders.id, payRequests.latestOrderId))
    .where(eq(payRequests.slug, clean))
    .limit(1)
  const row = rows[0]
  if (row === undefined) return null
  return {
    request: toPayRequest(row.request),
    latestOrder: row.latestOrder ? toPublicOrder(row.latestOrder) : null,
  }
}

export async function listPayRequestsForUser(
  userId: string
): Promise<PayRequest[]> {
  if (userId.trim().length === 0) return []
  const rows = await getDb()
    .select()
    .from(payRequests)
    .where(eq(payRequests.creatorUserId, userId))
    .orderBy(desc(payRequests.createdAt))
    .limit(30)
  return rows.map(toPayRequest)
}

export async function attachOrderToPayRequest(
  payRequestId: string,
  orderId: string,
  now: Date = new Date()
): Promise<PayRequest | null> {
  if (!isUuid(payRequestId) || !isUuid(orderId)) return null
  const rows = await getDb()
    .update(payRequests)
    .set({ latestOrderId: orderId, updatedAt: now })
    .where(
      and(eq(payRequests.id, payRequestId), isNull(payRequests.fulfilledAt))
    )
    .returning()
  const row = rows[0]
  return row === undefined ? null : toPayRequest(row)
}
