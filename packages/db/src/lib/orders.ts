import {
  bytesToHex,
  paymentHash,
  type FiberHashAlgorithm,
  type FiberInvoiceStatus,
} from "@workspace/fiber"
import { and, asc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm"

import { db } from "../index.ts"
import { decryptPreimage, encryptPreimage, preimagesMatch } from "./crypto.ts"
import { OrderConflict } from "./errors.ts"
import { orders, priceTicks, type OrderPatch, type OrderRow } from "../schema.ts"
import type { OrderStatus } from "../schema.ts"
import {
  capabilityTokenMatches,
  hashCapabilityToken,
  newCapabilityToken,
  normalizePaymentHash,
  requiredRow,
  requiredText,
  toPublicOrder,
  toWorkerOrder,
  variationFor,
  workerOrNull,
} from "./utils.ts"
import type {
  NewOrder,
  ProviderUpdate,
  PublicOrder,
  WorkerOrder,
} from "./types.ts"

export const CLAIM_STALE_MS = 120_000

const CLEARED_PREIMAGE = {
  preimageCiphertext: null,
  preimageNonce: null,
  preimageTag: null,
} satisfies OrderPatch

export async function createOrder(
  input: NewOrder
): Promise<{ order: PublicOrder; capabilityToken: string }> {
  const product = input.product
  const network = input.network
  const provider = input.provider
  const recipient = requiredText(input.recipient, "recipient", 64)
  const variationCode = variationFor(product, input.variationCode)
  if (input.amountShannons <= 0n) {
    throw new Error("amountShannons must be positive")
  }
  if (input.quoteExpiresAt <= input.quotedAt) {
    throw new Error("quoteExpiresAt must be after quotedAt")
  }
  const now = input.now ?? new Date()

  const ticks = await db
    .select({ id: priceTicks.id })
    .from(priceTicks)
    .where(eq(priceTicks.id, input.priceTickId))
    .limit(1)
  if (ticks[0] === undefined) {
    throw new Error("price tick does not exist")
  }

  const capabilityToken = newCapabilityToken()
  const rows = await db
    .insert(orders)
    .values({
      capabilityTokenHash: hashCapabilityToken(capabilityToken),
      product,
      network,
      recipient,
      variationCode,
      amountNgn: input.amountNgn,
      feeNgn: input.feeNgn,
      spread: input.spread,
      ngnPerCkb: input.ngnPerCkb,
      amountShannons: input.amountShannons,
      priceTickId: input.priceTickId,
      quotedAt: input.quotedAt,
      quoteExpiresAt: input.quoteExpiresAt,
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

export async function getWorkerOrder(
  id: string
): Promise<WorkerOrder | null> {
  const row = await getOrderRow(id)
  return row === null ? null : toWorkerOrder(row)
}

export async function claimCreatingInvoice(
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  const staleBefore = new Date(now.getTime() - CLAIM_STALE_MS)
  const rows = await db
    .update(orders)
    .set({ invoiceClaimedAt: now, updatedAt: now })
    .where(
      sql`${orders.id} = (
        SELECT ${orders.id} FROM ${orders}
        WHERE ${orders.status} = 'creating_invoice'
          AND ${orders.quoteExpiresAt} > ${now}
          AND (
            ${orders.invoiceClaimedAt} IS NULL
            OR ${orders.invoiceClaimedAt} < ${staleBefore}
          )
        ORDER BY ${orders.createdAt}
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )`
    )
    .returning()
  const row = rows[0]
  return row === undefined ? null : toWorkerOrder(row)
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
  const algorithm = input.hashAlgorithm ?? "ckb_hash"
  const hash = normalizePaymentHash(input.paymentHash)
  if (paymentHash(input.preimage, algorithm) !== hash) {
    throw new Error("paymentHash does not match the preimage")
  }

  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.paymentHash === hash) {
    const stored = decryptHeld(toWorkerOrder(row), input.appSecret)
    if (!preimagesMatch(stored, input.preimage)) {
      throw new OrderConflict(
        "stored preimage does not match this payment hash"
      )
    }
    if (row.hashAlgorithm !== algorithm) {
      throw new OrderConflict("order already uses a different hash algorithm")
    }
    return toWorkerOrder(row)
  }
  if (row.paymentHash !== null) {
    throw new OrderConflict("order already has a different payment hash")
  }
  if (row.status !== "creating_invoice") return null

  const encrypted = encryptPreimage(input.preimage, input.appSecret)
  const updated = await updateOrder(id, ["creating_invoice"], {
    paymentHash: hash,
    hashAlgorithm: algorithm,
    preimageCiphertext: encrypted.ciphertext,
    preimageNonce: encrypted.nonce,
    preimageTag: encrypted.tag,
    updatedAt: now,
  })
  return updated === null ? null : toWorkerOrder(updated)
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
  const updated = await updateOrder(id, ["creating_invoice"], {
    status: "awaiting_payment",
    invoiceAddress,
    fiberStatus: "Open",
    updatedAt: now,
  })
  return updated === null ? null : toWorkerOrder(updated)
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
  if (row.fiberStatus === null) {
    throw new OrderConflict("invoice has not been created")
  }
  if (row.fiberStatus === status) return toWorkerOrder(row)

  const patch: OrderPatch = { fiberStatus: status, updatedAt: now }
  if (status === "Received" && row.receivedAt === null) {
    if (input.holdDeadlineAt === undefined || input.holdDeadlineAt <= now) {
      throw new OrderConflict(
        "holdDeadlineAt must be after now when the invoice is Received"
      )
    }
    patch.receivedAt = now
    patch.holdDeadlineAt = input.holdDeadlineAt
  }

  const rows = await db
    .update(orders)
    .set(patch)
    .where(and(eq(orders.id, id), eq(orders.fiberStatus, row.fiberStatus)))
    .returning()
  const updated = rows[0]
  if (updated !== undefined) return toWorkerOrder(updated)
  const current = await getOrderRow(id)
  if (current?.fiberStatus === status) return toWorkerOrder(current)
  return null
}

export async function expireUnpaidOrder(
  id: string,
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.status === "expired") return toWorkerOrder(row)
  if (row.status !== "creating_invoice" && row.status !== "awaiting_payment") {
    return null
  }
  if (row.fiberStatus === "Received" || row.fiberStatus === "Paid") {
    throw new OrderConflict(
      "a held or paid invoice cannot expire; cancel or settle it"
    )
  }
  const fiberStatus = row.fiberStatus === "Open" ? "Cancelled" : row.fiberStatus
  const updated = await updateOrder(id, [row.status], {
    status: "expired",
    fiberStatus,
    ...CLEARED_PREIMAGE,
    updatedAt: now,
  })
  return updated === null ? null : toWorkerOrder(updated)
}

export async function beginPurchase(
  id: string,
  requestId: string,
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  const idForProvider = requiredText(requestId, "requestId", 64)
  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.status === "purchasing" && row.requestId === idForProvider) {
    return toWorkerOrder(row)
  }
  if (row.status !== "awaiting_payment") return null
  if (row.fiberStatus !== "Received") {
    throw new OrderConflict("payment is not held")
  }
  if (row.quoteExpiresAt <= now) {
    throw new OrderConflict("quote has expired")
  }
  if (row.holdDeadlineAt !== null && row.holdDeadlineAt <= now) {
    throw new OrderConflict("hold window has ended")
  }
  const updated = await updateOrder(id, ["awaiting_payment"], {
    status: "purchasing",
    requestId: idForProvider,
    providerStatus: "purchasing",
    updatedAt: now,
  })
  return updated === null ? null : toWorkerOrder(updated)
}

export async function recordProviderResult(
  id: string,
  result: ProviderUpdate,
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  const ref = requiredText(result.ref, "ref", 256)
  const row = await getOrderRow(id)
  if (row === null) return null

  switch (result.kind) {
    case "pending":
      if (row.status !== "purchasing") return null
      if (row.providerStatus === "pending" && row.providerRef === ref) {
        return toWorkerOrder(row)
      }
      return workerOrNull(
        await updateOrder(id, ["purchasing"], {
          providerStatus: "pending",
          providerRef: ref,
          updatedAt: now,
        })
      )
    case "delivered":
      if (row.status === "settling" && row.providerRef === ref) {
        return toWorkerOrder(row)
      }
      if (row.status !== "purchasing") return null
      return workerOrNull(
        await updateOrder(id, ["purchasing"], {
          status: "settling",
          providerStatus: "delivered",
          providerRef: ref,
          updatedAt: now,
        })
      )
    case "failed":
      if (row.status === "refunding" || row.status === "refunded") {
        return toWorkerOrder(row)
      }
      if (row.status !== "purchasing") return null
      return workerOrNull(
        await updateOrder(id, ["purchasing"], {
          status: "refunding",
          providerStatus: "failed",
          providerRef: ref,
          updatedAt: now,
        })
      )
    default: {
      const exhaustive: never = result
      throw new Error(`unsupported provider result: ${String(exhaustive)}`)
    }
  }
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
  if (row.status !== "awaiting_payment" && row.status !== "purchasing") {
    return null
  }
  if (row.fiberStatus !== "Received") {
    throw new OrderConflict("only a held payment can be refunded")
  }
  return workerOrNull(
    await updateOrder(id, [row.status], {
      status: "refunding",
      updatedAt: now,
    })
  )
}

export async function markRefunded(
  id: string,
  now: Date = new Date()
): Promise<WorkerOrder | null> {
  const row = await getOrderRow(id)
  if (row === null) return null
  if (row.status === "refunded") return toWorkerOrder(row)
  if (row.status !== "refunding") return null
  return workerOrNull(
    await updateOrder(id, ["refunding"], {
      status: "refunded",
      fiberStatus: "Cancelled",
      ...CLEARED_PREIMAGE,
      updatedAt: now,
    })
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
  return workerOrNull(
    await updateOrder(id, ["settling"], {
      status: "delivered",
      fiberStatus: "Paid",
      revealedPreimage: revealed,
      ...CLEARED_PREIMAGE,
      updatedAt: now,
    })
  )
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
    appSecret
  )
}

export async function listByStatus(
  status: OrderStatus
): Promise<WorkerOrder[]> {
  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.status, status))
    .orderBy(asc(orders.createdAt))
  return rows.map(toWorkerOrder)
}

export async function listUnpaidQuoteExpired(
  now: Date
): Promise<WorkerOrder[]> {
  const rows = await db
    .select()
    .from(orders)
    .where(
      and(
        inArray(orders.status, ["creating_invoice", "awaiting_payment"]),
        lte(orders.quoteExpiresAt, now),
        or(
          isNull(orders.fiberStatus),
          inArray(orders.fiberStatus, ["Open", "Expired"])
        )
      )
    )
    .orderBy(asc(orders.createdAt))
  return rows.map(toWorkerOrder)
}

export async function listLatePayments(
  now: Date
): Promise<WorkerOrder[]> {
  const rows = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.status, "awaiting_payment"),
        eq(orders.fiberStatus, "Received"),
        lte(orders.quoteExpiresAt, now)
      )
    )
    .orderBy(asc(orders.createdAt))
  return rows.map(toWorkerOrder)
}

async function getOrderRow(id: string): Promise<OrderRow | null> {
  const rows = await db.select().from(orders).where(eq(orders.id, id)).limit(1)
  return rows[0] ?? null
}

async function updateOrder(
  id: string,
  from: readonly OrderStatus[],
  patch: OrderPatch
): Promise<OrderRow | null> {
  const rows = await db
    .update(orders)
    .set(patch)
    .where(and(eq(orders.id, id), inArray(orders.status, [...from])))
    .returning()
  return rows[0] ?? null
}

function decryptHeld(order: WorkerOrder, appSecret: Uint8Array): Uint8Array {
  const preimage = decryptOrderPreimage(order, appSecret)
  if (preimage === null) {
    throw new OrderConflict("held preimage is missing")
  }
  return preimage
}
