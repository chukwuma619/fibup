import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  not,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import type { PgUpdateSetSource } from "drizzle-orm/pg-core"

import {
  bytesToHex,
  FINAL_EXPIRY_DELTA_MS,
  paymentHash,
  type FiberHashAlgorithm,
  type FiberInvoiceStatus,
} from "@workspace/fiber"
import { assertPurchaseRequestId } from "@workspace/providers"

import { getDb } from "../client.ts"
import { OrderConflict } from "../errors.ts"
import { notifyOrderEvent } from "../events.ts"
import { getOrderRow, updateOrder, type DbLike } from "../internal.ts"
import {
  normalizePaymentHash,
  requiredText,
  toWorkerOrder,
} from "../mappers.ts"
import {
  orders,
  payRequests,
  type OrderPatch,
  type OrderRow,
  type OrderStatus,
} from "../schema/index.ts"
import type { ProviderResult, WorkerOrder } from "../types.ts"
import { decryptPreimage, encryptPreimage, preimagesMatch } from "./crypto.ts"

export const CLAIM_STALE_MS = 120_000

const CLEARED_PREIMAGE = {
  preimageCiphertext: null,
  preimageNonce: null,
  preimageTag: null,
} satisfies OrderPatch

export async function getWorkerOrder(id: string): Promise<WorkerOrder | null> {
  const row = await getOrderRow(id)
  return row === null ? null : toWorkerOrder(row)
}

export async function getWorkerOrderByRequestId(
  requestId: string
): Promise<WorkerOrder | null> {
  const cleaned = requestId.trim()
  if (cleaned.length === 0) return null
  const rows = await getDb()
    .select()
    .from(orders)
    .where(eq(orders.requestId, cleaned))
    .limit(1)
  const row = rows[0]
  return row === undefined ? null : toWorkerOrder(row)
}

export async function claimCreatingInvoices(
  now: Date = new Date(),
  limit = 20
): Promise<WorkerOrder[]> {
  if (limit <= 0) return []
  const staleBefore = new Date(now.getTime() - CLAIM_STALE_MS)
  const rows = await getDb()
    .update(orders)
    .set({ invoiceClaimedAt: now, updatedAt: now })
    .where(
      sql`${orders.id} IN (
        SELECT ${orders.id} FROM ${orders}
        WHERE ${orders.status} = 'creating_invoice'
          AND ${orders.quoteExpiresAt} > ${now}
          AND (
            ${orders.nextCheckAt} IS NULL
            OR ${orders.nextCheckAt} <= ${now}
          )
          AND (
            ${orders.invoiceClaimedAt} IS NULL
            OR ${orders.invoiceClaimedAt} < ${staleBefore}
          )
        ORDER BY ${orders.createdAt}
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      )`
    )
    .returning()
  return rows.map(toWorkerOrder)
}

export async function claimCreatingInvoice(
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  const [first] = await claimCreatingInvoices(now, 1)
  return first ?? null
}

export async function releaseInvoiceClaim(
  id: string,
  input: { error: string; nextCheckAt: Date; now?: Date; claimedAt?: Date }
): Promise<WorkerOrder | null> {
  const now = input.now ?? new Date()
  const row = await getOrderRow(id)
  if (row === null || row.status !== "creating_invoice") return null
  const updated = await updateOrder(
    id,
    ["creating_invoice"],
    {
      invoiceClaimedAt: null,
      nextCheckAt: input.nextCheckAt,
      attemptCount: sql`${orders.attemptCount} + 1`,
      lastError: errorText(input.error),
      updatedAt: now,
    },
    input.claimedAt !== undefined
      ? eq(orders.invoiceClaimedAt, input.claimedAt)
      : undefined
  )
  return updated === null ? null : toWorkerOrder(updated)
}

export async function storePreimage(
  id: string,
  input: {
    preimage: Uint8Array
    paymentHash: string
    hashAlgorithm?: FiberHashAlgorithm
    appSecret: Uint8Array
    now?: Date
  }
): Promise<WorkerOrder | null> {
  const now = input.now ?? new Date()
  if (input.preimage.length !== 32) {
    throw new Error("preimage must be 32 bytes")
  }
  const algorithm = input.hashAlgorithm ?? "ckb_hash"
  const hash = normalizePaymentHash(input.paymentHash)
  if (paymentHash(input.preimage, algorithm) !== hash) {
    throw new Error("paymentHash does not match the preimage")
  }

  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.paymentHash === hash) {
    return samePreimage(row, input.preimage, algorithm, input.appSecret)
  }
  if (row.paymentHash !== null) {
    throw new OrderConflict("order already has a different payment hash")
  }
  if (row.status !== "creating_invoice") return null

  const encrypted = encryptPreimage(
    input.preimage,
    input.appSecret,
    orderAad(id)
  )
  const updated = await updateOrder(
    id,
    ["creating_invoice"],
    {
      paymentHash: hash,
      hashAlgorithm: algorithm,
      preimageCiphertext: encrypted.ciphertext,
      preimageNonce: encrypted.nonce,
      preimageTag: encrypted.tag,
      updatedAt: now,
    },
    isNull(orders.paymentHash)
  )
  if (updated !== null) return toWorkerOrder(updated)
  const current = await getOrderRow(id)
  if (current?.paymentHash === hash) {
    return samePreimage(current, input.preimage, algorithm, input.appSecret)
  }
  if (current?.paymentHash) {
    throw new OrderConflict("order already has a different payment hash")
  }
  return null
}

export async function attachInvoice(
  id: string,
  input: { invoiceAddress: string; now?: Date }
): Promise<WorkerOrder | null> {
  const now = input.now ?? new Date()
  const invoiceAddress = requiredText(
    input.invoiceAddress,
    "invoiceAddress",
    4096
  )
  const row = await getOrderRow(id)
  if (row === null) return null
  if (
    row.status === "awaiting_payment" &&
    row.invoiceAddress === invoiceAddress
  ) {
    return toWorkerOrder(row)
  }
  if (row.invoiceAddress !== null && row.invoiceAddress !== invoiceAddress) {
    throw new OrderConflict("order already has a different invoice")
  }
  if (row.status !== "creating_invoice") return null
  if (row.preimageCiphertext === null || row.paymentHash === null) {
    throw new OrderConflict("preimage is required before the invoice is saved")
  }
  if (row.quoteExpiresAt <= now) {
    throw new OrderConflict("quote has expired")
  }
  const updated = await updateOrder(
    id,
    ["creating_invoice"],
    {
      status: "awaiting_payment",
      invoiceAddress,
      fiberStatus: "Open",
      invoiceClaimedAt: null,
      nextCheckAt: null,
      lastError: null,
      updatedAt: now,
    },
    and(
      isNull(orders.invoiceAddress),
      isNotNull(orders.paymentHash),
      isNotNull(orders.preimageCiphertext),
      gt(orders.quoteExpiresAt, now)
    )
  )
  return notifyUpdated(updated)
}

export async function recordFiberStatus(
  id: string,
  input: {
    status: FiberInvoiceStatus
    holdDeadlineAt?: Date
    now?: Date
  }
): Promise<WorkerOrder | null> {
  const now = input.now ?? new Date()
  const status = input.status
  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.fiberStatus === null && row.paymentHash === null) {
    throw new OrderConflict("invoice has not been created")
  }
  if (row.fiberStatus === status) return toWorkerOrder(row)
  if (!canRecordFiberStatus(row.fiberStatus, status)) {
    throw new OrderConflict(
      `invoice cannot move from ${row.fiberStatus ?? "null"} to ${status}`
    )
  }

  const patch: PgUpdateSetSource<typeof orders> = {
    fiberStatus: status,
    updatedAt: now,
  }
  if (status === "Received") {
    const deadline = holdDeadline(input.holdDeadlineAt, now)
    patch.receivedAt = now
    patch.holdDeadlineAt = deadline
  } else if (status === "Cancelled" || status === "Expired") {
    Object.assign(patch, CLEARED_PREIMAGE)
  }

  const rows = await getDb()
    .update(orders)
    .set(patch)
    .where(
      and(
        eq(orders.id, id),
        row.fiberStatus === null
          ? isNull(orders.fiberStatus)
          : eq(orders.fiberStatus, row.fiberStatus)
      )
    )
    .returning()
  const updated = rows[0]
  if (updated !== undefined) return notifyUpdated(updated)
  const current = await getOrderRow(id)
  if (current?.fiberStatus === status) return toWorkerOrder(current)
  return null
}

async function closeUnpaidOrder(
  id: string,
  now: Date,
  options: {
    validate: (row: OrderRow) => void
    fiberStatus?: (row: OrderRow) => OrderRow["fiberStatus"]
    where: SQL | undefined
  }
): Promise<WorkerOrder | null> {
  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.status === "expired") return toWorkerOrder(row)
  if (row.status !== "creating_invoice" && row.status !== "awaiting_payment") {
    return null
  }
  options.validate(row)
  const patch: OrderPatch = {
    status: "expired",
    invoiceClaimedAt: null,
    nextCheckAt: null,
    ...CLEARED_PREIMAGE,
    updatedAt: now,
  }
  if (options.fiberStatus !== undefined) {
    patch.fiberStatus = options.fiberStatus(row)
  }
  const updated = await updateOrder(id, [row.status], patch, options.where)
  return notifyUpdated(updated)
}

export async function expireUnpaidOrder(
  id: string,
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  return closeUnpaidOrder(id, now, {
    validate(row) {
      if (row.quoteExpiresAt > now) {
        throw new OrderConflict("quote has not expired")
      }
      if (row.fiberStatus === "Received" || row.fiberStatus === "Paid") {
        throw new OrderConflict(
          "a held or paid invoice cannot expire; cancel or settle it"
        )
      }
    },
    fiberStatus: (row) =>
      row.fiberStatus === "Open" ? "Cancelled" : row.fiberStatus,
    where: and(
      lte(orders.quoteExpiresAt, now),
      or(
        isNull(orders.fiberStatus),
        inArray(orders.fiberStatus, ["Open", "Expired", "Cancelled"])
      )
    ),
  })
}

/** An unpaid order whose invoice is already `Cancelled` or `Expired`. */
export async function sealUnpaidOrder(
  id: string,
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  return closeUnpaidOrder(id, now, {
    validate(row) {
      if (row.fiberStatus !== "Cancelled" && row.fiberStatus !== "Expired") {
        throw new OrderConflict(
          "only a cancelled or expired invoice can be sealed"
        )
      }
    },
    where: inArray(orders.fiberStatus, ["Cancelled", "Expired"]),
  })
}

export async function beginPurchase(
  id: string,
  requestId: string,
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  const idForProvider = assertPurchaseRequestId(requestId, now)
  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.status === "purchasing" && row.requestId === idForProvider) {
    return toWorkerOrder(row)
  }
  if (row.status !== "awaiting_payment") return null
  if (row.fiberStatus !== "Received") {
    throw new OrderConflict("payment is not held")
  }
  if (row.deliverAt === null) {
    if (row.quoteExpiresAt <= now) {
      throw new OrderConflict("quote has expired")
    }
  } else {
    if (row.receivedAt === null || row.receivedAt >= row.quoteExpiresAt) {
      throw new OrderConflict("quote has expired before payment was received")
    }
    if (row.deliverAt > now) {
      throw new OrderConflict("scheduled delivery time has not arrived yet")
    }
  }
  if (row.holdDeadlineAt !== null && row.holdDeadlineAt <= now) {
    throw new OrderConflict("hold window has ended")
  }
  const quoteOrScheduleCheck =
    row.deliverAt === null
      ? gt(orders.quoteExpiresAt, now)
      : and(
          isNotNull(orders.receivedAt),
          lt(orders.receivedAt, orders.quoteExpiresAt),
          lte(orders.deliverAt, now)
        )
  const updated = await updateOrder(
    id,
    ["awaiting_payment"],
    {
      status: "purchasing",
      requestId: idForProvider,
      providerStatus: "purchasing",
      nextCheckAt: null,
      attemptCount: 0,
      lastError: null,
      updatedAt: now,
    },
    and(
      eq(orders.fiberStatus, "Received"),
      quoteOrScheduleCheck,
      or(isNull(orders.holdDeadlineAt), gt(orders.holdDeadlineAt, now))
    )
  )
  return notifyUpdated(updated)
}

export async function markPurchasePendingRequery(
  id: string,
  input: { nextCheckAt: Date; error?: string; now?: Date }
): Promise<WorkerOrder | null> {
  const now = input.now ?? new Date()
  const row = await getOrderRow(id)
  if (row === null || row.status !== "purchasing") return null
  return notifyUpdated(
    await updateOrder(
      id,
      ["purchasing"],
      {
        providerStatus: "pending",
        nextCheckAt: input.nextCheckAt,
        attemptCount: sql`${orders.attemptCount} + 1`,
        lastError: input.error === undefined ? null : errorText(input.error),
        updatedAt: now,
      },
      eq(orders.providerStatus, "purchasing")
    )
  )
}

async function scheduleRetryCheck(
  id: string,
  input: { nextCheckAt: Date; error?: string; now?: Date },
  options: {
    status: OrderStatus
    providerStatus?: OrderRow["providerStatus"]
  }
): Promise<WorkerOrder | null> {
  const now = input.now ?? new Date()
  const row = await getOrderRow(id)
  if (row === null || row.status !== options.status) return null
  if (
    options.providerStatus !== undefined &&
    row.providerStatus !== options.providerStatus
  ) {
    return null
  }
  const updated = await updateOrder(id, [options.status], {
    nextCheckAt: input.nextCheckAt,
    attemptCount: sql`${orders.attemptCount} + 1`,
    lastError:
      input.error === undefined ? row.lastError : errorText(input.error),
    updatedAt: now,
  })
  return updated === null ? null : toWorkerOrder(updated)
}

export async function scheduleRequery(
  id: string,
  input: { nextCheckAt: Date; error?: string; now?: Date }
): Promise<WorkerOrder | null> {
  return scheduleRetryCheck(id, input, { status: "purchasing" })
}

export async function recordProviderResult(
  id: string,
  result: ProviderResult,
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  const ref = requiredText(result.ref, "ref", 256)
  const token =
    result.token === undefined ? null : requiredText(result.token, "token", 128)
  const row = await getOrderRow(id)
  if (row === null) return null
  const canUpdateRef =
    row.providerRef === null ||
    row.providerRef === ref ||
    (row.requestId !== null && row.providerRef === row.requestId)
  if (!canUpdateRef) {
    throw new OrderConflict("order already has a different provider reference")
  }

  switch (result.status) {
    case "pending":
      if (row.status !== "purchasing") return null
      if (
        row.providerStatus === "pending" &&
        row.providerRef === ref &&
        result.nextCheckAt === undefined
      ) {
        return toWorkerOrder(row)
      }
      return notifyUpdated(
        await updateOrder(id, ["purchasing"], {
          providerStatus: "pending",
          providerRef: ref,
          nextCheckAt: result.nextCheckAt ?? null,
          attemptCount: sql`${orders.attemptCount} + 1`,
          lastError: null,
          updatedAt: now,
        })
      )
    case "delivered":
      if (
        (row.status === "settling" || row.status === "delivered") &&
        row.providerRef === ref
      ) {
        return toWorkerOrder(row)
      }
      if (row.status !== "purchasing") return null
      return notifyUpdated(
        await updateOrder(id, ["purchasing"], {
          status: "settling",
          providerStatus: "delivered",
          providerRef: ref,
          providerToken: token,
          nextCheckAt: null,
          lastError: null,
          updatedAt: now,
        })
      )
    case "failed":
      if (
        (row.status === "refunding" || row.status === "refunded") &&
        (row.providerRef === null || row.providerRef === ref)
      ) {
        return toWorkerOrder(row)
      }
      if (row.status !== "purchasing") return null
      return notifyUpdated(
        await updateOrder(id, ["purchasing"], {
          status: "refunding",
          providerStatus: "failed",
          providerRef: ref,
          nextCheckAt: null,
          lastError: null,
          updatedAt: now,
        })
      )
    default: {
      const exhaustive: never = result.status
      throw new Error(`unsupported provider result: ${String(exhaustive)}`)
    }
  }
}

/** A submitted vend is still unresolved when the Fiber hold must close. Capture the payment. */
export async function beginCapture(
  id: string,
  input: { ref?: string; now?: Date } = {}
): Promise<WorkerOrder | null> {
  const now = input.now ?? new Date()
  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.status === "reconciling") return toWorkerOrder(row)
  if (row.status !== "purchasing") return null
  if (row.requestId === null) {
    throw new OrderConflict("a vend must be submitted before capture")
  }
  if (row.fiberStatus !== "Received") {
    throw new OrderConflict("payment is not held")
  }
  const ref =
    input.ref === undefined
      ? row.providerRef
      : requiredText(input.ref, "ref", 256)
  return notifyUpdated(
    await updateOrder(
      id,
      ["purchasing"],
      {
        status: "reconciling",
        providerStatus: "pending",
        providerRef: ref,
        nextCheckAt: null,
        lastError: null,
        updatedAt: now,
      },
      and(eq(orders.fiberStatus, "Received"), isNotNull(orders.requestId))
    )
  )
}

export async function markCaptured(
  id: string,
  input: {
    preimage: Uint8Array
    appSecret: Uint8Array
    nextCheckAt: Date
    now?: Date
  }
): Promise<WorkerOrder | null> {
  const now = input.now ?? new Date()
  const revealed = bytesToHex(input.preimage)
  const row = await getOrderRow(id)
  if (row === null) return null
  if (
    row.status === "reconciling" &&
    row.fiberStatus === "Paid" &&
    row.revealedPreimage === revealed
  ) {
    return toWorkerOrder(row)
  }
  if (row.status !== "reconciling") return null
  const stored = decryptHeld(toWorkerOrder(row), input.appSecret)
  if (!preimagesMatch(stored, input.preimage)) {
    throw new OrderConflict(
      "revealed preimage does not match the held preimage"
    )
  }
  return notifyUpdated(
    await updateOrder(id, ["reconciling"], {
      fiberStatus: "Paid",
      revealedPreimage: revealed,
      providerStatus: "pending",
      nextCheckAt: input.nextCheckAt,
      lastError: null,
      ...CLEARED_PREIMAGE,
      updatedAt: now,
    })
  )
}

export async function scheduleCaptureCheck(
  id: string,
  input: { nextCheckAt: Date; error?: string; now?: Date }
): Promise<WorkerOrder | null> {
  return scheduleRetryCheck(id, input, {
    status: "reconciling",
    providerStatus: "pending",
  })
}

export async function completeCapturedDelivery(
  id: string,
  result: { ref: string; token?: string },
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  const ref = requiredText(result.ref, "ref", 256)
  const token =
    result.token === undefined ? null : requiredText(result.token, "token", 128)
  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.status === "delivered" && row.providerRef === ref) {
    return toWorkerOrder(row)
  }
  if (row.status !== "reconciling" || row.fiberStatus !== "Paid") return null
  const updated = await getDb().transaction(async (tx) => {
    const rowUpdated = await updateOrder(
      id,
      ["reconciling"],
      {
        status: "delivered",
        providerStatus: "delivered",
        providerRef: ref,
        providerToken: token,
        nextCheckAt: null,
        lastError: null,
        updatedAt: now,
      },
      eq(orders.fiberStatus, "Paid"),
      tx
    )
    if (rowUpdated !== null) {
      await markPayRequestFulfilled(rowUpdated.payRequestId, now, tx)
    }
    return rowUpdated
  })
  return notifyUpdated(updated)
}

const CAPTURE_MAKEGOOD =
  "Provider failed after the Fiber payment was captured. Fibup owes a make-good from its float."

export async function markCaptureFailed(
  id: string,
  input: { ref: string; now?: Date }
): Promise<WorkerOrder | null> {
  const now = input.now ?? new Date()
  const ref = requiredText(input.ref, "ref", 256)
  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.status === "reconciling" && row.providerStatus === "failed") {
    return toWorkerOrder(row)
  }
  if (row.status !== "reconciling" || row.fiberStatus !== "Paid") return null
  return notifyUpdated(
    await updateOrder(
      id,
      ["reconciling"],
      {
        providerStatus: "failed",
        providerRef: ref,
        nextCheckAt: null,
        lastError: CAPTURE_MAKEGOOD,
        updatedAt: now,
      },
      eq(orders.fiberStatus, "Paid")
    )
  )
}

export async function recordOrderError(
  id: string,
  input: { error: string; now?: Date }
): Promise<WorkerOrder | null> {
  const now = input.now ?? new Date()
  const rows = await getDb()
    .update(orders)
    .set({ lastError: errorText(input.error), updatedAt: now })
    .where(eq(orders.id, id))
    .returning()
  const row = rows[0]
  return row === undefined ? null : toWorkerOrder(row)
}

export async function beginRefund(
  id: string,
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.status === "refunding" || row.status === "refunded") {
    return toWorkerOrder(row)
  }
  if (
    row.status !== "creating_invoice" &&
    row.status !== "awaiting_payment" &&
    row.status !== "purchasing"
  ) {
    return null
  }
  if (
    row.status === "purchasing" &&
    row.requestId !== null &&
    row.providerStatus !== "failed"
  ) {
    return null
  }
  if (row.fiberStatus !== "Received") {
    throw new OrderConflict("only a held payment can be refunded")
  }
  return notifyUpdated(
    await updateOrder(
      id,
      [row.status],
      {
        status: "refunding",
        invoiceClaimedAt: null,
        nextCheckAt: null,
        updatedAt: now,
      },
      and(
        eq(orders.fiberStatus, "Received"),
        or(
          ne(orders.status, "purchasing"),
          isNull(orders.requestId),
          eq(orders.providerStatus, "failed")
        )
      )
    )
  )
}

export async function markRefunded(
  id: string,
  now: Date = new Date(),
  fiberStatus: "Cancelled" | "Expired" = "Cancelled"
): Promise<WorkerOrder | null> {
  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.status === "refunded") return toWorkerOrder(row)
  if (row.status !== "refunding") return null
  if (row.fiberStatus === "Paid") {
    throw new OrderConflict("paid invoice cannot be marked refunded")
  }
  return notifyUpdated(
    await updateOrder(
      id,
      ["refunding"],
      {
        status: "refunded",
        fiberStatus,
        nextCheckAt: null,
        ...CLEARED_PREIMAGE,
        updatedAt: now,
      },
      or(isNull(orders.fiberStatus), ne(orders.fiberStatus, "Paid"))
    )
  )
}

export async function markDelivered(
  id: string,
  input: { preimage: Uint8Array; appSecret: Uint8Array; now?: Date }
): Promise<WorkerOrder | null> {
  const now = input.now ?? new Date()
  const revealed = bytesToHex(input.preimage)
  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.status === "delivered" && row.revealedPreimage === revealed) {
    return toWorkerOrder(row)
  }
  if (row.status !== "settling") return null
  const stored = decryptHeld(toWorkerOrder(row), input.appSecret)
  if (!preimagesMatch(stored, input.preimage)) {
    throw new OrderConflict(
      "revealed preimage does not match the held preimage"
    )
  }
  const updated = await getDb().transaction(async (tx) => {
    const rowUpdated = await updateOrder(
      id,
      ["settling"],
      {
        status: "delivered",
        fiberStatus: "Paid",
        revealedPreimage: revealed,
        nextCheckAt: null,
        lastError: null,
        ...CLEARED_PREIMAGE,
        updatedAt: now,
      },
      undefined,
      tx
    )
    if (rowUpdated !== null && rowUpdated.payRequestId !== null) {
      await markPayRequestFulfilled(rowUpdated.payRequestId, now, tx)
    }
    return rowUpdated
  })
  return notifyUpdated(updated)
}

export function decryptOrderPreimage(
  order: WorkerOrder,
  appSecret: Uint8Array
): Uint8Array | null {
  if (
    order.preimageCiphertext === null ||
    order.preimageNonce === null ||
    order.preimageTag === null
  ) {
    return null
  }
  return decryptPreimage(
    {
      ciphertext: order.preimageCiphertext,
      nonce: order.preimageNonce,
      tag: order.preimageTag,
    },
    appSecret,
    orderAad(order.id)
  )
}

export async function listByStatus(
  status: OrderStatus,
  limit = 100
): Promise<WorkerOrder[]> {
  const rows = await getDb()
    .select()
    .from(orders)
    .where(eq(orders.status, status))
    .orderBy(asc(orders.createdAt))
    .limit(limit)
  return rows.map(toWorkerOrder)
}

export async function listAwaitingPaymentDue(
  now: Date = new Date(),
  limit = 100
): Promise<WorkerOrder[]> {
  const rows = await getDb()
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.status, "awaiting_payment"),
        not(
          and(
            eq(orders.fiberStatus, "Received"),
            isNotNull(orders.deliverAt),
            gt(orders.deliverAt, now)
          )!
        )
      )
    )
    .orderBy(asc(orders.createdAt))
    .limit(limit)
  return rows.map(toWorkerOrder)
}

export async function listDuePurchasing(
  now: Date,
  limit = 50
): Promise<WorkerOrder[]> {
  const rows = await getDb()
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.status, "purchasing"),
        or(isNull(orders.nextCheckAt), lte(orders.nextCheckAt, now))
      )
    )
    .orderBy(asc(orders.createdAt))
    .limit(limit)
  return rows.map(toWorkerOrder)
}

export async function listDueReconciliation(
  now: Date,
  limit = 50
): Promise<WorkerOrder[]> {
  const rows = await getDb()
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.status, "reconciling"),
        eq(orders.fiberStatus, "Paid"),
        eq(orders.providerStatus, "pending"),
        or(isNull(orders.nextCheckAt), lte(orders.nextCheckAt, now))
      )
    )
    .orderBy(asc(orders.createdAt))
    .limit(limit)
  return rows.map(toWorkerOrder)
}

export async function listSettlingActive(limit = 50): Promise<WorkerOrder[]> {
  const rows = await getDb()
    .select()
    .from(orders)
    .where(
      and(eq(orders.status, "settling"), eq(orders.fiberStatus, "Received"))
    )
    .orderBy(asc(orders.createdAt))
    .limit(limit)
  return rows.map(toWorkerOrder)
}

export async function listUnpaidQuoteExpired(
  now: Date,
  limit = 100
): Promise<WorkerOrder[]> {
  const rows = await getDb()
    .select()
    .from(orders)
    .where(
      and(
        inArray(orders.status, ["creating_invoice", "awaiting_payment"]),
        lte(orders.quoteExpiresAt, now),
        or(
          isNull(orders.fiberStatus),
          inArray(orders.fiberStatus, ["Open", "Expired", "Cancelled"])
        )
      )
    )
    .orderBy(asc(orders.createdAt))
    .limit(limit)
  return rows.map(toWorkerOrder)
}

/** Held payments whose Fibup deadline has passed. Fiber will not refund them on its own. */
export async function listHeldPastDeadline(
  now: Date,
  limit = 100
): Promise<WorkerOrder[]> {
  const rows = await getDb()
    .select()
    .from(orders)
    .where(
      and(
        inArray(orders.status, [
          "awaiting_payment",
          "purchasing",
          "settling",
          "refunding",
          "reconciling",
        ]),
        eq(orders.fiberStatus, "Received"),
        lte(orders.holdDeadlineAt, now)
      )
    )
    .orderBy(asc(orders.createdAt))
    .limit(limit)
  return rows.map(toWorkerOrder)
}

export async function listAwaitingDryRun(
  now: Date = new Date(),
  limit = 20,
  excludeIds: readonly string[] = []
): Promise<WorkerOrder[]> {
  if (limit <= 0) return []
  const conditions = [
    eq(orders.status, "awaiting_payment"),
    eq(orders.fiberStatus, "Open"),
    gt(orders.quoteExpiresAt, now),
    isNotNull(orders.invoiceAddress),
    isNull(orders.demoDryRunFeeShannons),
  ]
  if (excludeIds.length > 0) {
    conditions.push(notInArray(orders.id, [...excludeIds]))
  }
  const rows = await getDb()
    .select()
    .from(orders)
    .where(and(...conditions))
    .orderBy(asc(orders.createdAt))
    .limit(limit)
  return rows.map(toWorkerOrder)
}

export async function recordDemoDryRun(
  id: string,
  input: { feeShannons: bigint; hops: number | null; now?: Date }
): Promise<WorkerOrder | null> {
  const now = input.now ?? new Date()
  const rows = await getDb()
    .update(orders)
    .set({
      demoDryRunFeeShannons: input.feeShannons,
      demoDryRunHops: input.hops,
      updatedAt: now,
    })
    .where(and(eq(orders.id, id), isNull(orders.demoDryRunFeeShannons)))
    .returning()
  return notifyUpdated(rows[0] ?? null)
}

export async function claimDemoPayOrders(
  now: Date = new Date(),
  limit = 10
): Promise<WorkerOrder[]> {
  if (limit <= 0) return []
  const rows = await getDb()
    .update(orders)
    .set({ demoPayStatus: "sent", updatedAt: now })
    .where(
      sql`${orders.id} IN (
        SELECT ${orders.id} FROM ${orders}
        WHERE ${orders.status} = 'awaiting_payment'
          AND ${orders.fiberStatus} = 'Open'
          AND ${orders.demoPayStatus} = 'requested'
          AND ${orders.invoiceAddress} IS NOT NULL
          AND ${orders.quoteExpiresAt} > ${now}
        ORDER BY ${orders.demoPayRequestedAt}
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      )`
    )
    .returning()
  for (const row of rows) {
    try {
      await notifyOrderEvent({
        orderId: row.id,
        status: row.status,
        kind: "updated",
      })
    } catch {
      // Non-fatal: SSE fallback polling or subsequent updates notify clients.
    }
  }
  return rows.map(toWorkerOrder)
}

export async function recordDemoPayFailure(
  id: string,
  error: string,
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  const rows = await getDb()
    .update(orders)
    .set({
      demoPayStatus: "failed",
      demoPayError: errorText(error),
      updatedAt: now,
    })
    .where(eq(orders.id, id))
    .returning()
  return notifyUpdated(rows[0] ?? null)
}

async function notifyUpdated(
  row: OrderRow | null
): Promise<WorkerOrder | null> {
  if (row === null) return null
  try {
    await notifyOrderEvent({
      orderId: row.id,
      status: row.status,
      kind: "updated",
    })
  } catch {
    // Non-fatal: DB state already committed.
  }
  return toWorkerOrder(row)
}

function orderAad(orderId: string): Uint8Array {
  return new TextEncoder().encode(orderId)
}

async function markPayRequestFulfilled(
  payRequestId: string | null,
  now: Date,
  db: DbLike = getDb()
): Promise<void> {
  if (payRequestId === null) return
  await db
    .update(payRequests)
    .set({ fulfilledAt: now, updatedAt: now })
    .where(eq(payRequests.id, payRequestId))
}

function errorText(message: string): string {
  const trimmed = message.trim()
  return trimmed.length === 0 ? "worker error" : trimmed.slice(0, 500)
}

function samePreimage(
  row: OrderRow,
  preimage: Uint8Array,
  algorithm: FiberHashAlgorithm,
  appSecret: Uint8Array
): WorkerOrder {
  const stored = decryptHeld(toWorkerOrder(row), appSecret)
  if (!preimagesMatch(stored, preimage)) {
    throw new OrderConflict("stored preimage does not match this payment hash")
  }
  if (row.hashAlgorithm !== algorithm) {
    throw new OrderConflict("order already uses a different hash algorithm")
  }
  return toWorkerOrder(row)
}

function decryptHeld(order: WorkerOrder, appSecret: Uint8Array): Uint8Array {
  const preimage = decryptOrderPreimage(order, appSecret)
  if (preimage === null) {
    throw new OrderConflict("held preimage is missing")
  }
  return preimage
}

function canRecordFiberStatus(
  from: FiberInvoiceStatus | null,
  to: FiberInvoiceStatus
): boolean {
  if (from === null) {
    return to === "Received" || to === "Cancelled" || to === "Expired"
  }
  switch (from) {
    case "Open":
      return to === "Received" || to === "Cancelled" || to === "Expired"
    case "Received":
      return to === "Cancelled" || to === "Expired"
    case "Paid":
    case "Cancelled":
    case "Expired":
      return false
    default: {
      const exhaustive: never = from
      throw new Error(`unsupported fiber status: ${String(exhaustive)}`)
    }
  }
}

function holdDeadline(deadline: Date | undefined, now: Date): Date {
  if (deadline === undefined || deadline.getTime() <= now.getTime()) {
    throw new OrderConflict(
      "holdDeadlineAt must be after now when the invoice is Received"
    )
  }
  if (deadline.getTime() > now.getTime() + FINAL_EXPIRY_DELTA_MS) {
    throw new OrderConflict("holdDeadlineAt is past the final expiry delta")
  }
  return deadline
}
