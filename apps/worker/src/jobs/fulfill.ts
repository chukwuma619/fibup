import {
  beginCapture,
  beginPurchase,
  completeCapturedDelivery,
  listDuePurchasing,
  listDueReconciliation,
  listHeldPastDeadline,
  markCaptureFailed,
  markPurchasePendingRequery,
  recordProviderResult,
  scheduleCaptureCheck,
  scheduleRequery,
  type WorkerOrder,
} from "@workspace/db/worker"
import { fromMinorUnits } from "@workspace/pricing"
import {
  ProviderError,
  lagosRequestId,
  newRequestId,
  type TopupRequest,
  type TopupResult,
} from "@workspace/providers"

import { nextRequeryAt } from "../lib/backoff.ts"
import { holdClosed, providerFor, runEach, type JobContext } from "../types.ts"
import { finishRefund, refundHeld, settleOrder } from "./settle.ts"

type TopupOutcome =
  | { kind: "result"; result: TopupResult }
  | { kind: "retry"; error: string }
  | { kind: "invalid"; error: string }

export async function requeryPurchasing(ctx: JobContext): Promise<void> {
  const orders = (await listDuePurchasing(ctx.now)).filter(
    (order) => !ctx.seenOrderIds.has(order.id) && !holdClosed(order, ctx.now)
  )
  await runEach(
    orders,
    ctx.result,
    (order) => requery(ctx, order),
    ctx.concurrency
  )
}

export async function enforceDeadlines(ctx: JobContext): Promise<void> {
  const orders = (await listHeldPastDeadline(ctx.now)).filter(
    (order) => !ctx.seenOrderIds.has(order.id)
  )
  await runEach(
    orders,
    ctx.result,
    (order) => deadline(ctx, order),
    ctx.concurrency
  )
}

const MAX_RECONCILE_ATTEMPTS = 20

export async function reconcileCaptured(ctx: JobContext): Promise<void> {
  const orders = (await listDueReconciliation(ctx.now)).filter(
    (order) => !ctx.seenOrderIds.has(order.id)
  )
  await runEach(
    orders,
    ctx.result,
    (order) => reconcile(ctx, order),
    ctx.concurrency
  )
}

export async function buyOrder(
  ctx: JobContext,
  order: WorkerOrder
): Promise<void> {
  ctx.seenOrderIds.add(order.id)
  const requestId = order.requestId ?? newRequestId(ctx.now)
  const started = await beginPurchase(order.id, requestId, ctx.now)
  if (started?.requestId == null) return
  const outcome = await readTopup(
    providerFor(ctx.providers, started.provider).purchase(
      topupRequest(started, started.requestId)
    )
  )
  if (outcome.kind === "retry") {
    await markPurchasePendingRequery(started.id, {
      nextCheckAt: nextRequeryAt(0, ctx.now),
      error: outcome.error,
      now: ctx.now,
    })
    return
  }
  if (outcome.kind === "invalid") {
    await failPurchase(ctx, started, started.requestId)
    return
  }
  if (outcome.result.status !== "failed") {
    ctx.result.purchased += 1
  }
  await applyProvider(ctx, started, outcome.result)
}

async function requery(ctx: JobContext, order: WorkerOrder): Promise<void> {
  if (order.requestId === null || holdClosed(order, ctx.now)) return
  ctx.seenOrderIds.add(order.id)
  const provider = providerFor(ctx.providers, order.provider)
  const request = topupRequest(order, order.requestId)

  const isInitialPurchaseRetry = order.providerStatus === "purchasing"
  const sameLagosDay =
    order.requestId.slice(0, 8) === lagosRequestId(ctx.now).slice(0, 8)
  const outcome = await readTopup(
    isInitialPurchaseRetry && sameLagosDay
      ? provider.purchase(request)
      : provider.requery(order.requestId)
  )

  if (outcome.kind === "retry") {
    if (isInitialPurchaseRetry) {
      await markPurchasePendingRequery(order.id, {
        nextCheckAt: nextRequeryAt(order.attemptCount, ctx.now),
        error: outcome.error,
        now: ctx.now,
      })
    } else {
      await scheduleRequery(order.id, {
        nextCheckAt: nextRequeryAt(order.attemptCount, ctx.now),
        error: outcome.error,
        now: ctx.now,
      })
    }
    return
  }

  if (outcome.kind === "invalid") {
    if (isInitialPurchaseRetry) {
      await failPurchase(ctx, order, order.requestId)
      return
    }
    ctx.result.failures.push({ orderId: order.id, message: outcome.error })
    await scheduleRequery(order.id, {
      nextCheckAt: nextRequeryAt(order.attemptCount, ctx.now),
      error: outcome.error,
      now: ctx.now,
    })
    return
  }

  await applyProvider(ctx, order, outcome.result)
}

async function deadline(ctx: JobContext, order: WorkerOrder): Promise<void> {
  ctx.seenOrderIds.add(order.id)
  if (order.status === "refunding") {
    await finishRefund(ctx, order)
    return
  }
  if (order.status === "reconciling" || order.status === "settling") {
    await settleOrder(ctx, order)
    return
  }
  if (
    order.providerStatus === "delivered" &&
    deliveryConfirmed(order, {
      status: "delivered",
      requestId: order.requestId ?? "",
      ref: order.providerRef ?? order.requestId ?? "provider",
      token: order.providerToken ?? undefined,
    })
  ) {
    if (order.status === "purchasing") {
      await applyProvider(ctx, order, {
        status: "delivered",
        requestId: order.requestId ?? "",
        ref: order.providerRef ?? order.requestId ?? "provider",
        token: order.providerToken ?? undefined,
      })
    } else {
      await settleOrder(ctx, order)
    }
    return
  }
  if (order.requestId === null) {
    await refundHeld(ctx, order)
    return
  }

  const provider = providerFor(ctx.providers, order.provider)
  const finalOutcome = await readTopup(provider.requery(order.requestId))
  if (
    finalOutcome.kind === "result" &&
    deliveryConfirmed(order, finalOutcome.result)
  ) {
    await applyProvider(ctx, order, finalOutcome.result)
    return
  }
  if (
    finalOutcome.kind === "result" &&
    finalOutcome.result.status === "failed"
  ) {
    await refundFailed(ctx, order, finalOutcome.result.ref)
    return
  }
  if (
    finalOutcome.kind === "invalid" &&
    order.providerStatus === "purchasing"
  ) {
    await failPurchase(ctx, order, order.requestId)
    return
  }
  const ref =
    finalOutcome.kind === "result" ? finalOutcome.result.ref : order.requestId
  await captureUnresolved(ctx, order, ref)
}

async function reconcile(ctx: JobContext, order: WorkerOrder): Promise<void> {
  if (order.requestId === null || order.fiberStatus !== "Paid") return
  const outcome = await readTopup(
    providerFor(ctx.providers, order.provider).requery(order.requestId)
  )
  if (outcome.kind === "result" && deliveryConfirmed(order, outcome.result)) {
    await completeCapturedDelivery(
      order.id,
      { ref: outcome.result.ref, token: outcome.result.token },
      ctx.now
    )
    return
  }
  if (outcome.kind === "result" && outcome.result.status === "failed") {
    await markCaptureFailed(order.id, { ref: outcome.result.ref, now: ctx.now })
    return
  }
  if (order.attemptCount >= MAX_RECONCILE_ATTEMPTS) {
    await markCaptureFailed(order.id, {
      ref: order.providerRef ?? order.requestId,
      now: ctx.now,
    })
    return
  }
  await scheduleCaptureCheck(order.id, {
    nextCheckAt: nextRequeryAt(order.attemptCount, ctx.now),
    error: outcome.kind === "result" ? undefined : outcome.error,
    now: ctx.now,
  })
}

async function applyProvider(
  ctx: JobContext,
  order: WorkerOrder,
  result: TopupResult
): Promise<void> {
  if (result.status === "failed") {
    await refundFailed(ctx, order, result.ref)
    return
  }

  if (result.status === "delivered" && !deliveryConfirmed(order, result)) {
    await recordProviderResult(
      order.id,
      {
        status: "pending",
        ref: result.ref,
        nextCheckAt: nextRequeryAt(order.attemptCount, ctx.now),
      },
      ctx.now
    )
    return
  }

  const nextCheckAt =
    result.status === "pending"
      ? nextRequeryAt(order.attemptCount, ctx.now)
      : undefined
  const updated = await recordProviderResult(
    order.id,
    {
      status: result.status,
      ref: result.ref,
      token: result.token,
      nextCheckAt,
    },
    ctx.now
  )
  if (updated === null) return
  if (updated.status === "settling") await settleOrder(ctx, updated)
}

async function failPurchase(
  ctx: JobContext,
  order: WorkerOrder,
  requestId: string
): Promise<void> {
  const failed = await recordProviderResult(
    order.id,
    { status: "failed", ref: requestId },
    ctx.now
  )
  if (failed === null) return
  await finishRefund(ctx, failed)
}

async function refundFailed(
  ctx: JobContext,
  order: WorkerOrder,
  ref: string
): Promise<void> {
  const failed = await recordProviderResult(
    order.id,
    { status: "failed", ref },
    ctx.now
  )
  if (failed === null) return
  await finishRefund(ctx, failed)
}

async function captureUnresolved(
  ctx: JobContext,
  order: WorkerOrder,
  ref: string
): Promise<void> {
  const captured = await beginCapture(order.id, { ref, now: ctx.now })
  if (captured === null) return
  await settleOrder(ctx, captured)
}

function deliveryConfirmed(order: WorkerOrder, result: TopupResult): boolean {
  if (result.status !== "delivered") return false
  if (order.product !== "electricity" || order.variationCode !== "prepaid") {
    return true
  }
  return result.token !== undefined && result.token.trim().length > 0
}

function topupRequest(order: WorkerOrder, requestId: string): TopupRequest {
  const request: TopupRequest = {
    product: order.product,
    network: order.network,
    recipient: order.recipient,
    amount: fromMinorUnits(order.amountMinor),
    currency: order.currency,
    requestId,
  }
  if (order.variationCode !== null) request.variationCode = order.variationCode
  return request
}

async function readTopup(
  purchase: Promise<TopupResult>
): Promise<TopupOutcome> {
  try {
    return { kind: "result", result: await purchase }
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error
    switch (error.code) {
      case "timeout":
      case "no_response":
      case "unexpected":
      case "upstream":
        return { kind: "retry", error: error.message }
      case "invalid":
        return { kind: "invalid", error: error.message }
      default: {
        const exhaustive: never = error.code
        throw new Error(`unsupported provider error: ${String(exhaustive)}`, {
          cause: error,
        })
      }
    }
  }
}
