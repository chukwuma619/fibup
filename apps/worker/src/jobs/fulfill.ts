import {
  beginPurchase,
  listDuePurchasing,
  listHeldPastDeadline,
  markPurchasePendingRequery,
  recordProviderResult,
  scheduleRequery,
  switchProviderForFailover,
  type WorkerOrder,
} from "@workspace/db/worker"
import {
  ProviderError,
  lagosRequestId,
  newRequestId,
  type ProviderName,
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
  await runEach(orders, ctx.result, (order) => requery(ctx, order))
}

export async function enforceDeadlines(ctx: JobContext): Promise<void> {
  const orders = (await listHeldPastDeadline(ctx.now)).filter(
    (order) => !ctx.seenOrderIds.has(order.id)
  )
  await runEach(orders, ctx.result, (order) => deadline(ctx, order))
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
  ctx.result.purchased += 1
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
        nextCheckAt: nextRequeryAt(order.attemptCount + 1, ctx.now),
        error: outcome.error,
        now: ctx.now,
      })
    }
    return
  }

  if (outcome.kind === "invalid") {
    ctx.result.failures.push({ orderId: order.id, message: outcome.error })
    await scheduleRequery(order.id, {
      nextCheckAt: nextRequeryAt(order.attemptCount + 1, ctx.now),
      error: outcome.error,
      now: ctx.now,
    })
    return
  }

  await applyProvider(ctx, order, outcome.result)
}

async function deadline(ctx: JobContext, order: WorkerOrder): Promise<void> {
  ctx.seenOrderIds.add(order.id)
  if (order.providerStatus === "delivered" || order.status === "settling") {
    await settleOrder(ctx, order)
    return
  }
  if (order.status === "purchasing" && order.requestId !== null) {
    const provider = providerFor(ctx.providers, order.provider)
    const finalOutcome = await readTopup(provider.requery(order.requestId))
    if (
      finalOutcome.kind === "result" &&
      finalOutcome.result.status === "delivered"
    ) {
      await applyProvider(ctx, order, finalOutcome.result)
      return
    }
  }
  await refundHeld(ctx, order)
}

async function applyProvider(
  ctx: JobContext,
  order: WorkerOrder,
  result: TopupResult
): Promise<void> {
  if (result.status === "failed") {
    await failoverOrRefund(ctx, order, result.ref, "provider returned failed")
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

async function failoverOrRefund(
  ctx: JobContext,
  order: WorkerOrder,
  ref: string,
  reason: string
): Promise<void> {
  const backup = nextFailoverProvider(ctx, order.provider)
  if (backup !== null && !holdClosed(order, ctx.now)) {
    const switched = await switchProviderForFailover(order.id, {
      fromProvider: order.provider,
      toProvider: backup,
      requestId: newRequestId(ctx.now),
      error: reason,
      now: ctx.now,
    })
    if (switched !== null && switched.requestId !== null) {
      const outcome = await readTopup(
        providerFor(ctx.providers, switched.provider).purchase(
          topupRequest(switched, switched.requestId)
        )
      )
      if (outcome.kind === "retry") {
        await markPurchasePendingRequery(switched.id, {
          nextCheckAt: nextRequeryAt(0, ctx.now),
          error: outcome.error,
          now: ctx.now,
        })
        return
      }
      if (outcome.kind === "invalid") {
        await failPurchase(ctx, switched, switched.requestId)
        return
      }
      ctx.result.purchased += 1
      await applyProvider(ctx, switched, outcome.result)
      return
    }
  }

  const failed = await recordProviderResult(
    order.id,
    { status: "failed", ref },
    ctx.now
  )
  if (failed === null) return
  await finishRefund(ctx, failed)
}

function nextFailoverProvider(
  ctx: JobContext,
  current: ProviderName
): ProviderName | null {
  if (ctx.failoverOrder.length === 0) return null
  const idx = ctx.failoverOrder.indexOf(current)
  const candidates =
    idx === -1 ? ctx.failoverOrder : ctx.failoverOrder.slice(idx + 1)
  for (const candidate of candidates) {
    if (candidate !== current && ctx.providers[candidate] !== undefined) {
      return candidate
    }
  }
  return null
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

function topupRequest(order: WorkerOrder, requestId: string): TopupRequest {
  const request: TopupRequest = {
    product: order.product,
    network: order.network,
    recipient: order.recipient,
    amountNgn: order.amountNgn,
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
