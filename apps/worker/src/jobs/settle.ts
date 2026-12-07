import {
  beginRefund,
  decryptOrderPreimage,
  listByStatus,
  listHeldPastDeadline,
  markDelivered,
  markRefunded,
  type WorkerOrder,
} from "@workspace/db/worker"
import {
  FiberClient,
  FiberRpcError,
  settleHoldInvoice,
  type FiberInvoiceStatus,
} from "@workspace/fiber"

import { runEach, type JobContext } from "../types.ts"

export async function enforceDeadlines(ctx: JobContext): Promise<void> {
  await runEach(await listHeldPastDeadline(ctx.now), ctx.result, (order) =>
    deadline(ctx, order)
  )
}

export async function settlePending(ctx: JobContext): Promise<void> {
  await runEach(await listByStatus("settling"), ctx.result, (order) =>
    settleOrder(ctx, order)
  )
}

export async function finishRefunds(ctx: JobContext): Promise<void> {
  await runEach(await listByStatus("refunding"), ctx.result, (order) =>
    finishRefund(ctx, order)
  )
}

async function deadline(ctx: JobContext, order: WorkerOrder): Promise<void> {
  if (order.providerStatus === "delivered" || order.status === "settling") {
    await settleOrder(ctx, order)
    return
  }
  await refundHeld(ctx, order)
}

export async function settleOrder(
  ctx: JobContext,
  order: WorkerOrder
): Promise<void> {
  if (order.paymentHash === null) return
  const preimage = decryptOrderPreimage(order, ctx.appSecret)
  if (preimage === null) {
    throw new Error("held preimage is missing")
  }
  try {
    await settleHoldInvoice(ctx.fiber, {
      paymentHash: order.paymentHash,
      preimage,
      hashAlgorithm: order.hashAlgorithm,
    })
  } catch (error) {
    if (!(error instanceof FiberRpcError)) throw error
  }
  const snapshot = await ctx.fiber.getInvoice(order.paymentHash)
  if (snapshot.status !== "Paid") return
  const delivered = await markDelivered(order.id, {
    preimage,
    appSecret: ctx.appSecret,
    now: ctx.now,
  })
  if (delivered?.status === "delivered") ctx.result.settled += 1
}

export async function refundHeld(
  ctx: JobContext,
  order: WorkerOrder
): Promise<void> {
  if (order.status === "refunded") return
  const refunding =
    order.status === "refunding" ? order : await beginRefund(order.id, ctx.now)
  if (refunding === null) return
  await finishRefund(ctx, refunding)
}

export async function finishRefund(
  ctx: JobContext,
  order: WorkerOrder
): Promise<void> {
  if (order.paymentHash !== null) {
    const closed = await readCancelled(ctx.fiber, order.paymentHash)
    if (closed === "paid") return
    if (closed !== "cancelled") return
  }
  const refunded = await markRefunded(order.id, ctx.now)
  if (refunded?.status === "refunded") ctx.result.refunded += 1
}

export async function readCancelled(
  fiber: FiberClient,
  paymentHash: string
): Promise<"cancelled" | "paid" | "retry"> {
  try {
    return classify(await fiber.cancelInvoice(paymentHash))
  } catch (error) {
    if (!(error instanceof FiberRpcError)) throw error
    try {
      return classify(await fiber.getInvoice(paymentHash))
    } catch (readError) {
      if (
        readError instanceof FiberRpcError &&
        /not found/i.test(readError.message)
      ) {
        return "cancelled"
      }
      return "retry"
    }
  }
}

function classify(snapshot: {
  status: FiberInvoiceStatus
}): "cancelled" | "paid" | "retry" {
  switch (snapshot.status) {
    case "Cancelled":
    case "Expired":
      return "cancelled"
    case "Paid":
      return "paid"
    case "Open":
    case "Received":
      return "retry"
    default: {
      const exhaustive: never = snapshot.status
      throw new Error(`unsupported invoice status: ${String(exhaustive)}`)
    }
  }
}
