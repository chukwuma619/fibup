import {
  beginRefund,
  decryptOrderPreimage,
  listByStatus,
  listSettlingActive,
  markCaptured,
  markDelivered,
  markRefunded,
  recordFiberStatus,
  recordOrderError,
  type WorkerOrder,
} from "@workspace/db/worker"
import {
  FiberClient,
  FiberRpcError,
  settleHoldInvoice,
  type FiberInvoiceStatus,
} from "@workspace/fiber"

import { runEach, type JobContext } from "../types.ts"

export async function settlePending(ctx: JobContext): Promise<void> {
  const orders = (await listSettlingActive()).filter(
    (order) => !ctx.seenOrderIds.has(order.id)
  )
  await runEach(
    orders,
    ctx.result,
    (order) => settleOrder(ctx, order),
    ctx.concurrency
  )
}

export async function finishRefunds(ctx: JobContext): Promise<void> {
  const orders = (await listByStatus("refunding")).filter(
    (order) => !ctx.seenOrderIds.has(order.id)
  )
  await runEach(
    orders,
    ctx.result,
    (order) => finishRefund(ctx, order),
    ctx.concurrency
  )
}

export async function settleOrder(
  ctx: JobContext,
  order: WorkerOrder
): Promise<void> {
  if (order.paymentHash === null) return
  ctx.seenOrderIds.add(order.id)
  const preimage = decryptOrderPreimage(order, ctx.appSecret)
  if (preimage === null) {
    throw new Error("held preimage is missing")
  }
  try {
    let settleError: FiberRpcError | null = null
    try {
      await settleHoldInvoice(ctx.fiber, {
        paymentHash: order.paymentHash,
        preimage,
        hashAlgorithm: order.hashAlgorithm,
      })
    } catch (error) {
      if (!(error instanceof FiberRpcError)) throw error
      settleError = error
    }

    const snapshot = await ctx.fiber.getInvoice(order.paymentHash)
    if (snapshot.status === "Paid") {
      if (order.status === "reconciling") {
        const captured = await markCaptured(order.id, {
          preimage,
          appSecret: ctx.appSecret,
          nextCheckAt: ctx.now,
          now: ctx.now,
        })
        if (captured?.fiberStatus === "Paid") ctx.result.settled += 1
        return
      }
      const delivered = await markDelivered(order.id, {
        preimage,
        appSecret: ctx.appSecret,
        now: ctx.now,
      })
      if (delivered?.status === "delivered") ctx.result.settled += 1
      return
    }

    if (snapshot.status === "Cancelled" || snapshot.status === "Expired") {
      const message =
        "hold expired before settlement; manual reconciliation required"
      await recordFiberStatus(order.id, {
        status: snapshot.status,
        now: ctx.now,
      })
      await recordOrderError(order.id, { error: message, now: ctx.now })
      ctx.result.failures.push({ orderId: order.id, message })
      return
    }

    if (settleError !== null) {
      await recordOrderError(order.id, {
        error: settleError.message,
        now: ctx.now,
      })
      ctx.result.failures.push({
        orderId: order.id,
        message: settleError.message,
      })
    }
  } finally {
    preimage.fill(0)
  }
}

export async function refundHeld(
  ctx: JobContext,
  order: WorkerOrder
): Promise<void> {
  ctx.seenOrderIds.add(order.id)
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
  ctx.seenOrderIds.add(order.id)
  let fiberStatus: "Cancelled" | "Expired" = "Cancelled"
  if (order.paymentHash !== null) {
    const closed = await readCancelled(ctx.fiber, order.paymentHash, {
      allowNotFound: false,
    })
    if (closed.status === "paid") {
      const message = "invoice is paid and cannot be refunded"
      await recordOrderError(order.id, { error: message, now: ctx.now })
      throw new Error(message)
    }
    if (closed.status !== "cancelled") {
      if (closed.error !== undefined) {
        await recordOrderError(order.id, { error: closed.error, now: ctx.now })
        ctx.result.failures.push({ orderId: order.id, message: closed.error })
      }
      return
    }
    fiberStatus = closed.fiberStatus ?? "Cancelled"
  }
  const refunded = await markRefunded(order.id, ctx.now, fiberStatus)
  if (refunded?.status === "refunded") ctx.result.refunded += 1
}

export async function readCancelled(
  fiber: FiberClient,
  paymentHash: string,
  options: { allowNotFound?: boolean } = {}
): Promise<{
  status: "cancelled" | "paid" | "retry"
  fiberStatus?: "Cancelled" | "Expired"
  error?: string
}> {
  try {
    return classify(await fiber.cancelInvoice(paymentHash))
  } catch (error) {
    if (!(error instanceof FiberRpcError)) throw error
    try {
      return classify(await fiber.getInvoice(paymentHash))
    } catch (readError) {
      if (
        options.allowNotFound &&
        readError instanceof FiberRpcError &&
        /not found/i.test(readError.message)
      ) {
        return { status: "cancelled", fiberStatus: "Cancelled" }
      }
      return {
        status: "retry",
        error: readError instanceof Error ? readError.message : error.message,
      }
    }
  }
}

function classify(snapshot: { status: FiberInvoiceStatus }): {
  status: "cancelled" | "paid" | "retry"
  fiberStatus?: "Cancelled" | "Expired"
} {
  switch (snapshot.status) {
    case "Cancelled":
      return { status: "cancelled", fiberStatus: "Cancelled" }
    case "Expired":
      return { status: "cancelled", fiberStatus: "Expired" }
    case "Paid":
      return { status: "paid" }
    case "Open":
    case "Received":
      return { status: "retry" }
    default: {
      const exhaustive: never = snapshot.status
      throw new Error(`unsupported invoice status: ${String(exhaustive)}`)
    }
  }
}
