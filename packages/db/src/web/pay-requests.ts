import { randomBytes } from "node:crypto"

import { desc, eq } from "drizzle-orm"

import { normalizeTarget } from "@workspace/providers"

import { getDb } from "../client.ts"
import { OrderConflict } from "../errors.ts"
import {
  isUuid,
  requiredRow,
  requiredText,
  toPayRequest,
  toPublicOrder,
} from "../mappers.ts"
import { MAX_ORDER_AMOUNT_NGN } from "../limits.ts"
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
  if (
    !Number.isSafeInteger(input.amountNgn) ||
    input.amountNgn <= 0 ||
    input.amountNgn > MAX_ORDER_AMOUNT_NGN
  ) {
    throw new OrderConflict(
      `amountNgn must be a positive whole number up to ₦${MAX_ORDER_AMOUNT_NGN.toLocaleString("en-NG")}`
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
      amountNgn: input.amountNgn,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  return toPayRequest(
    requiredRow(rows[0], "pay request insert returned no row")
  )
}

export async function getPayRequestBySlug(
  slug: string
): Promise<PayRequestWithOrder | null> {
  const clean = slug.trim()
  if (clean.length === 0 || clean.length > 64) return null
  const rows = await getDb()
    .select()
    .from(payRequests)
    .where(eq(payRequests.slug, clean))
    .limit(1)
  const row = rows[0]
  if (row === undefined) return null
  let latestOrder: PublicOrder | null = null
  if (row.latestOrderId !== null) {
    const orderRows = await getDb()
      .select(publicOrderColumns)
      .from(orders)
      .where(eq(orders.id, row.latestOrderId))
      .limit(1)
    if (orderRows[0] !== undefined) {
      latestOrder = toPublicOrder(orderRows[0])
    }
  }
  return { request: toPayRequest(row), latestOrder }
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
    .where(eq(payRequests.id, payRequestId))
    .returning()
  const row = rows[0]
  return row === undefined ? null : toPayRequest(row)
}
