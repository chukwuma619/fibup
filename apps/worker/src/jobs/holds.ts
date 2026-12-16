import {
  expireUnpaidOrder,
  listAwaitingPaymentDue,
  listUnpaidQuoteExpired,
  recordFiberStatus,
  recordOrderError,
  sealUnpaidOrder,
  type WorkerOrder,
} from "@workspace/db/worker"
import { FiberRpcError, type InvoiceSnapshot } from "@workspace/fiber"

import {
  MAX_SAFE_HOLD_MS,
  holdDeadline,
  receivedDeadline,
} from "../lib/hold-window.ts"
import { holdClosed, quoteClosed, runEach, type JobContext } from "../types.ts"
import { buyOrder } from "./fulfill.ts"
import { readCancelled, refundHeld } from "./settle.ts"

export async function expireUnpaidOrders(ctx: JobContext): Promise<void> {
  await runEach(
    await listUnpaidQuoteExpired(ctx.now),
    ctx.result,
    (order) => expireUnpaid(ctx, order),
    ctx.concurrency
  )
}

export async function watchAwaitingPayment(ctx: JobContext): Promise<void> {
  const orders = (await listAwaitingPaymentDue(ctx.now)).filter(
    (order) => !ctx.seenOrderIds.has(order.id)
  )
  await runEach(
    orders,
    ctx.result,
    (order) => watch(ctx, order),
    ctx.concurrency
  )
}

async function expireUnpaid(
  ctx: JobContext,
  order: WorkerOrder
): Promise<void> {
  ctx.seenOrderIds.add(order.id)
  if (order.paymentHash === null) {
    const expired = await expireUnpaidOrder(order.id, ctx.now)
    if (expired?.status === "expired") ctx.result.expired += 1
    return
  }

  let snapshot: InvoiceSnapshot
  try {
    snapshot = await ctx.fiber.getInvoice(order.paymentHash)
  } catch (error) {
    if (
      order.invoiceAddress === null &&
      error instanceof FiberRpcError &&
      /not found/i.test(error.message)
    ) {
      const expired = await expireUnpaidOrder(order.id, ctx.now)
      if (expired?.status === "expired") ctx.result.expired += 1
      return
    }
    throw error
  }

  if (snapshot.status === "Received") {
    const recorded = await recordFiberStatus(order.id, {
      status: "Received",
      holdDeadlineAt: holdDeadline(ctx.now, ctx.holdWindowMs),
      now: ctx.now,
    })
    if (recorded === null) return
    await refundHeld(ctx, recorded)
    return
  }
  if (snapshot.status === "Paid") {
    throw new Error("invoice is paid and cannot expire")
  }
  if (snapshot.status === "Open") {
    const closed = await readCancelled(ctx.fiber, order.paymentHash, {
      allowNotFound: order.invoiceAddress === null,
    })
    if (closed.status === "paid") {
      throw new Error("invoice is paid and cannot expire")
    }
    if (closed.status !== "cancelled") {
      if (closed.error !== undefined) {
        await recordOrderError(order.id, { error: closed.error, now: ctx.now })
        ctx.result.failures.push({ orderId: order.id, message: closed.error })
      }
      return
    }
    const expired = await expireUnpaidOrder(order.id, ctx.now)
    if (expired?.status === "expired") ctx.result.expired += 1
    return
  }

  if (order.fiberStatus !== snapshot.status) {
    const recorded = await recordFiberStatus(order.id, {
      status: snapshot.status,
      now: ctx.now,
    })
    if (recorded === null) return
  }
  const sealed = await sealUnpaidOrder(order.id, ctx.now)
  if (sealed?.status === "expired") ctx.result.expired += 1
}

async function watch(ctx: JobContext, order: WorkerOrder): Promise<void> {
  if (order.paymentHash === null || order.invoiceAddress === null) return
  ctx.seenOrderIds.add(order.id)
  const snapshot = await ctx.fiber.getInvoice(order.paymentHash)
  let current = order
  if (snapshot.status !== order.fiberStatus) {
    const recorded = await recordFiberStatus(order.id, {
      status: snapshot.status,
      holdDeadlineAt:
        snapshot.status === "Received"
          ? receivedDeadline(order.deliverAt, ctx.now, ctx.holdWindowMs)
          : undefined,
      now: ctx.now,
    })
    if (recorded === null) return
    current = recorded
  }

  if (
    current.fiberStatus === "Cancelled" ||
    current.fiberStatus === "Expired"
  ) {
    const sealed = await sealUnpaidOrder(current.id, ctx.now)
    if (sealed?.status === "expired") ctx.result.expired += 1
    return
  }
  if (
    current.fiberStatus !== "Received" ||
    current.status !== "awaiting_payment"
  ) {
    return
  }

  if (current.deliverAt === null) {
    if (quoteClosed(current, ctx.now) || holdClosed(current, ctx.now)) {
      await refundHeld(ctx, current)
      return
    }
    await buyOrder(ctx, current)
    return
  }

  // Scheduled order: reject if paid after quote expired, or if deliverAt would breach the safe hold window.
  const receivedAt = current.receivedAt ?? ctx.now
  if (receivedAt.getTime() >= current.quoteExpiresAt.getTime()) {
    await refundHeld(ctx, current)
    return
  }
  if (
    current.deliverAt.getTime() >
      receivedAt.getTime() + MAX_SAFE_HOLD_MS - 60_000 ||
    holdClosed(current, ctx.now)
  ) {
    await refundHeld(ctx, current)
    return
  }
  if (current.deliverAt.getTime() > ctx.now.getTime()) {
    return
  }
  await buyOrder(ctx, current)
}
