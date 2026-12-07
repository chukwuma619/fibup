import {
  expireUnpaidOrder,
  listByStatus,
  listUnpaidQuoteExpired,
  recordFiberStatus,
  sealUnpaidOrder,
  type WorkerOrder,
} from "@workspace/db/worker"

import { holdDeadline } from "../lib/hold-window.ts"
import { holdClosed, quoteClosed, runEach, type JobContext } from "../types.ts"
import { buyOrder } from "./fulfill.ts"
import { readCancelled, refundHeld } from "./settle.ts"

export async function expireUnpaidOrders(ctx: JobContext): Promise<void> {
  await runEach(await listUnpaidQuoteExpired(ctx.now), ctx.result, (order) =>
    expireUnpaid(ctx, order)
  )
}

export async function watchAwaitingPayment(ctx: JobContext): Promise<void> {
  await runEach(await listByStatus("awaiting_payment"), ctx.result, (order) =>
    watch(ctx, order)
  )
}

async function expireUnpaid(
  ctx: JobContext,
  order: WorkerOrder
): Promise<void> {
  if (order.paymentHash === null || order.invoiceAddress === null) {
    const expired = await expireUnpaidOrder(order.id, ctx.now)
    if (expired?.status === "expired") ctx.result.expired += 1
    return
  }

  const snapshot = await ctx.fiber.getInvoice(order.paymentHash)
  if (snapshot.status === "Received") {
    const recorded = await recordFiberStatus(order.id, {
      status: "Received",
      holdDeadlineAt: holdDeadline(ctx.now),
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
    const closed = await readCancelled(ctx.fiber, order.paymentHash)
    if (closed !== "cancelled") return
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
  const snapshot = await ctx.fiber.getInvoice(order.paymentHash)
  let current = order
  if (snapshot.status !== order.fiberStatus) {
    const recorded = await recordFiberStatus(order.id, {
      status: snapshot.status,
      holdDeadlineAt:
        snapshot.status === "Received" ? holdDeadline(ctx.now) : undefined,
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
  if (quoteClosed(current, ctx.now) || holdClosed(current, ctx.now)) {
    await refundHeld(ctx, current)
    return
  }
  await buyOrder(ctx, current)
}
