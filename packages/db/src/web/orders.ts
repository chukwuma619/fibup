import {
  and,
  count,
  desc,
  eq,
  gt,
  gte,
  isNotNull,
  isNull,
  or,
  sql,
} from "drizzle-orm"

import { lockCurrencyQuote } from "@workspace/pricing"
import {
  isFiatCurrency,
  normalizeTarget,
  type ProviderName,
} from "@workspace/providers"

import { getDb } from "../client.ts"
import { OrderConflict } from "../errors.ts"
import { notifyOrderEvent } from "../events.ts"
import { getPublicOrderRow, type PublicOrderRow } from "../internal.ts"
import { publicOrderColumns } from "../order-columns.ts"
import {
  capabilityTokenMatches,
  hashCapabilityToken,
  isUuid,
  newCapabilityToken,
  toPriceTick,
  toPublicOrder,
} from "../mappers.ts"
import {
  ACTIVE_HOLD_STATUSES,
  DEMO_PAY_MAX_PER_PAYER,
  MAX_OPEN_ANONYMOUS_HOLDS,
  MAX_OPEN_HOLDS_PER_PAYER,
  MAX_OPEN_HOLDS_PER_RECIPIENT,
  MAX_ORDER_AMOUNT_NGN,
  OPEN_HOLD_STATUSES,
} from "../limits.ts"
import {
  orders,
  payRequests,
  priceTicks,
  type FiberAsset,
} from "../schema/index.ts"
import type { Database } from "../client.ts"
import type { NewOrder, PriceTick, PublicOrder } from "../types.ts"

export const MAX_SCHEDULE_LEAD_MS = 50 * 60 * 1_000

const activeHoldStatusSql = sql.raw(
  ACTIVE_HOLD_STATUSES.map((status) => `'${status}'`).join(", ")
)

function columnIdent(column: { name: string }) {
  return sql.identifier(column.name)
}

const returningPublicOrderColumns = sql.join(
  Object.entries(publicOrderColumns).map(
    ([key, column]) => sql`${columnIdent(column)} as ${sql.identifier(key)}`
  ),
  sql`, `
)

function firstReturnedRow<T>(result: unknown): T | undefined {
  const rows = Array.isArray(result)
    ? result
    : typeof result === "object" &&
        result !== null &&
        "rows" in result &&
        Array.isArray(result.rows)
      ? result.rows
      : []
  const row = rows[0]
  return typeof row === "object" && row !== null ? (row as T) : undefined
}
const DEMO_PAY_WINDOW_MS = 10 * 60 * 1_000
const DEMO_PAY_MAX_PER_WINDOW = 15
const MAX_PG_INT = 2_147_483_647

export async function createOrder(
  input: NewOrder
): Promise<{ order: PublicOrder; capabilityToken: string }> {
  const target = normalizeTarget(input)
  const provider = knownProvider(input.provider)
  const asset = knownAsset(input.asset ?? "CKB")
  if (!isFiatCurrency(input.currency)) {
    throw new OrderConflict("currency must be NGN, GHS, KES, GBP, EUR, or USD")
  }
  if (
    !Number.isSafeInteger(input.amount) ||
    input.amount <= 0 ||
    input.amount > MAX_PG_INT ||
    !Number.isSafeInteger(input.fee) ||
    input.fee < 0 ||
    input.fee > MAX_PG_INT
  ) {
    throw new OrderConflict(
      "amount and fee must be whole numbers in the face currency"
    )
  }
  if (input.currency === "NGN" && input.amount !== input.amountNgn) {
    throw new OrderConflict("NGN order amount must match amountNgn")
  }
  if (input.amountNgn > MAX_ORDER_AMOUNT_NGN) {
    throw new OrderConflict(
      `amountNgn exceeds the maximum order of ₦${MAX_ORDER_AMOUNT_NGN.toLocaleString("en-NG")}`
    )
  }
  const normalizedUserId = input.userId?.trim() || undefined
  const now = input.now ?? new Date()
  const quotedAt = input.quotedAt ?? now
  if (quotedAt.getTime() > now.getTime()) {
    throw new OrderConflict("quotedAt cannot be in the future")
  }
  if (!isUuid(input.priceTickId)) {
    throw new OrderConflict("price tick does not exist")
  }
  if (input.payRequestId !== undefined && !isUuid(input.payRequestId)) {
    throw new OrderConflict("pay request does not exist")
  }
  const deliverAt = input.deliverAt ?? null
  if (deliverAt !== null) {
    if (deliverAt.getTime() <= now.getTime()) {
      throw new OrderConflict("scheduled delivery time must be in the future")
    }
    if (deliverAt.getTime() > now.getTime() + MAX_SCHEDULE_LEAD_MS) {
      throw new OrderConflict(
        "scheduled delivery cannot exceed 50 minutes inside the hold window"
      )
    }
  }

  let stored: PriceTick
  if (
    input.priceTick !== undefined &&
    input.priceTick.id === input.priceTickId
  ) {
    stored = input.priceTick
  } else {
    const ticks = await getDb()
      .select()
      .from(priceTicks)
      .where(eq(priceTicks.id, input.priceTickId))
      .limit(1)
    const tick = ticks[0]
    if (tick === undefined) {
      throw new OrderConflict("price tick does not exist")
    }
    stored = toPriceTick(tick)
  }
  const quote = lockCurrencyQuote({
    amount: input.amount,
    currency: input.currency,
    tick: {
      coingeckoUsd: stored.coingeckoUsd,
      coingeckoNgn: stored.coingeckoNgn,
      coingeckoGhs: stored.coingeckoGhs,
      coingeckoKes: stored.coingeckoKes,
      coingeckoGbp: stored.coingeckoGbp,
      coingeckoEur: stored.coingeckoEur,
      binanceCkbUsdt: stored.binanceCkbUsdt,
      fetchedAt: stored.fetchedAt,
    },
    quotedAt,
  })
  if (quote.amountNgn > MAX_ORDER_AMOUNT_NGN) {
    throw new OrderConflict(
      `amountNgn exceeds the maximum order of ₦${MAX_ORDER_AMOUNT_NGN.toLocaleString("en-NG")}`
    )
  }
  if (quote.quoteExpiresAt.getTime() <= now.getTime()) {
    throw new OrderConflict("quote has already expired")
  }

  const capabilityToken = newCapabilityToken()
  // Name only the columns fibup_web may insert. Drizzle's insert lists every
  // column as DEFAULT, and Postgres then rejects the statement because the
  // website role cannot write Fiber secret columns.
  const row = await getDb().transaction(async (tx) => {
    if (input.payRequestId !== undefined) {
      const locked = await tx
        .select({
          id: payRequests.id,
          fulfilledAt: payRequests.fulfilledAt,
          latestOrderId: payRequests.latestOrderId,
        })
        .from(payRequests)
        .where(eq(payRequests.id, input.payRequestId))
        .for("update")
        .limit(1)
      const payRequest = locked[0]
      if (payRequest === undefined) {
        throw new OrderConflict("pay request does not exist")
      }
      if (payRequest.fulfilledAt !== null) {
        throw new OrderConflict(
          "This family request has already been fulfilled"
        )
      }
      if (payRequest.latestOrderId !== null) {
        const existingOrders = await tx
          .select({ status: orders.status })
          .from(orders)
          .where(eq(orders.id, payRequest.latestOrderId))
          .limit(1)
        const existingStatus = existingOrders[0]?.status
        if (
          existingStatus !== undefined &&
          (OPEN_HOLD_STATUSES as readonly string[]).includes(existingStatus)
        ) {
          throw new OrderConflict(
            "A payment for this family request is already in progress"
          )
        }
      }
    }
    await lockHoldBuckets(tx, {
      userId: normalizedUserId,
      recipient: target.recipient,
    })
    await assertOpenHoldCapacity(tx, {
      userId: normalizedUserId,
      recipient: target.recipient,
    })
    const inserted = await tx.execute<PublicOrderRow>(sql`
      insert into ${orders} (
        ${columnIdent(orders.capabilityTokenHash)},
        ${columnIdent(orders.userId)},
        ${columnIdent(orders.payRequestId)},
        ${columnIdent(orders.deliverAt)},
        ${columnIdent(orders.asset)},
        ${columnIdent(orders.product)},
        ${columnIdent(orders.network)},
        ${columnIdent(orders.recipient)},
        ${columnIdent(orders.variationCode)},
        ${columnIdent(orders.currency)},
        ${columnIdent(orders.amount)},
        ${columnIdent(orders.fee)},
        ${columnIdent(orders.amountNgn)},
        ${columnIdent(orders.feeNgn)},
        ${columnIdent(orders.spread)},
        ${columnIdent(orders.fiatPerCkb)},
        ${columnIdent(orders.amountShannons)},
        ${columnIdent(orders.priceTickId)},
        ${columnIdent(orders.quotedAt)},
        ${columnIdent(orders.quoteExpiresAt)},
        ${columnIdent(orders.provider)},
        ${columnIdent(orders.createdAt)},
        ${columnIdent(orders.updatedAt)}
      ) values (
        ${hashCapabilityToken(capabilityToken)},
        ${normalizedUserId ?? null},
        ${input.payRequestId ?? null},
        ${deliverAt},
        ${asset},
        ${target.product},
        ${target.network},
        ${target.recipient},
        ${target.variationCode ?? null},
        ${input.currency},
        ${input.amount},
        ${input.fee},
        ${quote.amountNgn},
        ${quote.feeNgn},
        ${quote.spread},
        ${quote.fiatPerCkb},
        ${quote.amountShannons.toString()},
        ${stored.id},
        ${quote.quotedAt},
        ${quote.quoteExpiresAt},
        ${provider},
        ${now},
        ${now}
      )
      returning ${returningPublicOrderColumns}
    `)
    const created = firstReturnedRow<PublicOrderRow>(inserted)
    if (created !== undefined && input.payRequestId !== undefined) {
      await tx
        .update(payRequests)
        .set({ latestOrderId: created.id, updatedAt: now })
        .where(eq(payRequests.id, input.payRequestId))
    }
    return created
  })
  if (row === undefined) {
    throw new OrderConflict("order insert returned no row")
  }
  try {
    await notifyOrderEvent({
      orderId: row.id,
      status: row.status,
      kind: "created",
    })
  } catch {
    // Non-fatal: worker fallback polling picks up newly created orders.
  }
  return { order: toPublicOrder(row), capabilityToken }
}

export async function readOrder(
  id: string,
  capabilityToken: string
): Promise<PublicOrder | null> {
  return readOrderAuthorized(id, { capabilityToken })
}

export async function readOrderAuthorized(
  id: string,
  auth: { capabilityToken?: string | null; userId?: string | null }
): Promise<PublicOrder | null> {
  if (!isUuid(id)) return null
  const row = await getPublicOrderRow(id)
  if (row === null) return null
  if (
    auth.capabilityToken &&
    capabilityTokenMatches(auth.capabilityToken, row.capabilityTokenHash)
  ) {
    return toPublicOrder(row)
  }
  if (auth.userId && row.userId === auth.userId) {
    return toPublicOrder(row)
  }
  return null
}

/**
 * Reads a public order snapshot by ID without re-checking capability/session
 * authorization. Call only for order IDs already authorized via
 * `readOrderAuthorized` (e.g. coalesced SSE broadcasts).
 */
export async function readPublicOrderById(
  id: string
): Promise<PublicOrder | null> {
  if (!isUuid(id)) return null
  const row = await getPublicOrderRow(id)
  if (row === null) return null
  return toPublicOrder(row)
}

export async function countOrdersForUser(userId: string): Promise<number> {
  if (userId.trim().length === 0) return 0
  const rows = await getDb()
    .select({ value: count() })
    .from(orders)
    .where(eq(orders.userId, userId))
  return Number(rows[0]?.value ?? 0)
}

export async function listOrdersForUser(
  userId: string,
  limit = 30
): Promise<PublicOrder[]> {
  if (userId.trim().length === 0) return []
  const rows = await getDb()
    .select(publicOrderColumns)
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt))
    .limit(limit)
  return rows.map(toPublicOrder)
}

export type RequestDemoPayResult =
  | { ok: true; order: PublicOrder }
  | { ok: false; status: 404 | 409 | 429; message: string }

export type RequestDemoPayOptions = {
  now?: Date
  maxShannons?: bigint
}

export async function requestDemoPay(
  id: string,
  auth: { capabilityToken?: string | null; userId?: string | null },
  nowOrOptions: Date | RequestDemoPayOptions = new Date()
): Promise<RequestDemoPayResult> {
  const now =
    nowOrOptions instanceof Date
      ? nowOrOptions
      : (nowOrOptions.now ?? new Date())
  const maxShannons =
    nowOrOptions instanceof Date ? undefined : nowOrOptions.maxShannons

  const order = await readOrderAuthorized(id, auth)
  if (order === null) {
    return { ok: false, status: 404, message: "Order not found" }
  }
  if (order.fiberStatus === "Received") {
    return {
      ok: false,
      status: 409,
      message: "Payment is already held in flight",
    }
  }
  if (order.status !== "awaiting_payment" || order.invoiceAddress === null) {
    return {
      ok: false,
      status: 409,
      message: "Invoice is not ready or no longer awaiting payment",
    }
  }
  if (order.quoteExpiresAt.getTime() <= now.getTime()) {
    return { ok: false, status: 409, message: "Quote has expired" }
  }
  if (maxShannons !== undefined && order.amountShannons > maxShannons) {
    return {
      ok: false,
      status: 409,
      message: `Order exceeds hosted demo wallet cap of ${maxShannons} shannons`,
    }
  }
  if (order.demoPayStatus === "failed") {
    return {
      ok: false,
      status: 409,
      message: order.demoPayError ?? "Demo payment failed",
    }
  }
  if (order.demoPayStatus !== "none") {
    return {
      ok: true,
      order,
    }
  }

  const windowStart = new Date(now.getTime() - DEMO_PAY_WINDOW_MS)
  const bucketUserId = order.userId

  const outcome = await getDb().transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(904201)`)
    const counts = await tx
      .select({ value: count() })
      .from(orders)
      .where(
        and(
          isNotNull(orders.demoPayRequestedAt),
          gte(orders.demoPayRequestedAt, windowStart)
        )
      )
    if (Number(counts[0]?.value ?? 0) >= DEMO_PAY_MAX_PER_WINDOW) {
      return {
        ok: false as const,
        status: 429 as const,
        message:
          "Demo buyer wallet is busy (rate limit reached). Pay with Fiber Studio or try again in a few minutes.",
      }
    }

    const payerCounts = await tx
      .select({ value: count() })
      .from(orders)
      .where(
        and(
          bucketUserId !== null
            ? eq(orders.userId, bucketUserId)
            : isNull(orders.userId),
          isNotNull(orders.demoPayRequestedAt),
          gte(orders.demoPayRequestedAt, windowStart)
        )
      )
    if (Number(payerCounts[0]?.value ?? 0) >= DEMO_PAY_MAX_PER_PAYER) {
      return {
        ok: false as const,
        status: 429 as const,
        message:
          "You have reached the hosted demo wallet limit for now. Pay from your own Fiber wallet or try again in a few minutes.",
      }
    }

    const updated = await tx
      .update(orders)
      .set({
        demoPayStatus: "requested",
        demoPayRequestedAt: now,
        demoPayError: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(orders.id, id),
          eq(orders.status, "awaiting_payment"),
          eq(orders.demoPayStatus, "none"),
          isNotNull(orders.invoiceAddress),
          gt(orders.quoteExpiresAt, now),
          or(isNull(orders.fiberStatus), eq(orders.fiberStatus, "Open"))
        )
      )
      .returning(publicOrderColumns)
    return { ok: true as const, row: updated[0] }
  })

  if (!outcome.ok) {
    return outcome
  }
  const row = outcome.row
  if (row === undefined) {
    const refreshed = await readOrderAuthorized(id, auth)
    if (
      refreshed !== null &&
      (refreshed.demoPayStatus === "requested" ||
        refreshed.demoPayStatus === "sent")
    ) {
      return { ok: true, order: refreshed }
    }
    return {
      ok: false,
      status: 409,
      message: "Invoice is no longer eligible for demo payment",
    }
  }
  try {
    await notifyOrderEvent({
      orderId: row.id,
      status: row.status,
      kind: "updated",
    })
  } catch {
    // Non-fatal: worker polling picks up requested demo payments.
  }
  return { ok: true, order: toPublicOrder(row) }
}

type DbExecutor = Pick<Database, "select" | "execute">

function lockKey32(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash | 0
}

async function lockHoldBuckets(
  db: DbExecutor,
  input: { userId?: string; recipient: string }
): Promise<void> {
  const payerKey = input.userId?.trim() ? `user:${input.userId.trim()}` : "anon"
  const recipientKey = `${payerKey}:recipient:${input.recipient}`
  await db.execute(
    sql`SELECT pg_advisory_xact_lock(1, ${lockKey32(payerKey)}), pg_advisory_xact_lock(2, ${lockKey32(recipientKey)})`
  )
}

async function assertOpenHoldCapacity(
  db: DbExecutor,
  input: {
    userId?: string
    recipient: string
  }
): Promise<void> {
  const payerId = input.userId?.trim() ?? ""
  const isSignedIn = payerId.length > 0
  const payerCondition = isSignedIn
    ? eq(orders.userId, payerId)
    : isNull(orders.userId)
  const recipientCondition = eq(orders.recipient, input.recipient)

  const rows = await db
    .select({
      payerCount: sql<number>`count(*)::int`,
      recipientCount: sql<number>`count(*) filter (where ${recipientCondition})::int`,
    })
    .from(orders)
    .where(
      and(sql`${orders.status} in (${activeHoldStatusSql})`, payerCondition)
    )

  const payerCount = Number(rows[0]?.payerCount ?? 0)
  const recipientCount = Number(rows[0]?.recipientCount ?? 0)

  if (isSignedIn) {
    if (payerCount >= MAX_OPEN_HOLDS_PER_PAYER) {
      throw new OrderConflict(
        `You already have ${MAX_OPEN_HOLDS_PER_PAYER} open payments. Finish one before starting another.`
      )
    }
  } else if (payerCount >= MAX_OPEN_ANONYMOUS_HOLDS) {
    throw new OrderConflict(
      "Too many open payments right now. Wait for one to finish and try again."
    )
  }

  if (recipientCount >= MAX_OPEN_HOLDS_PER_RECIPIENT) {
    throw new OrderConflict(
      "This number or meter already has an open payment. Wait for it to finish before starting another."
    )
  }
}

function knownProvider(provider: ProviderName): ProviderName {
  switch (provider) {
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
