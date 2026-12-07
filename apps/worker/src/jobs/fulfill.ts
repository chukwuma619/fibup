import {
  beginPurchase,
  listByStatus,
  recordProviderResult,
  type WorkerOrder,
} from "@workspace/db/worker"
import {
  ProviderError,
  newRequestId,
  type TopupRequest,
  type TopupResult,
} from "@workspace/providers"

import { holdClosed, providerFor, runEach, type JobContext } from "../types.ts"
import { finishRefund, settleOrder } from "./settle.ts"

export async function requeryPurchasing(ctx: JobContext): Promise<void> {
  await runEach(await listByStatus("purchasing"), ctx.result, (order) =>
    requery(ctx, order)
  )
}

export async function buyOrder(
  ctx: JobContext,
  order: WorkerOrder
): Promise<void> {
  const requestId = order.requestId ?? newRequestId(ctx.now)
  const started = await beginPurchase(order.id, requestId, ctx.now)
  if (started?.requestId == null) return
  const outcome = await readTopup(
    providerFor(ctx.providers, started.provider).purchase(
      topupRequest(started, started.requestId)
    )
  )
  if (outcome === "retry") return
  if (outcome === "invalid") {
    await failPurchase(ctx, started, started.requestId)
    return
  }
  ctx.result.purchased += 1
  await applyProvider(ctx, started.id, outcome)
}

async function requery(ctx: JobContext, order: WorkerOrder): Promise<void> {
  if (order.requestId === null || holdClosed(order, ctx.now)) return
  const provider = providerFor(ctx.providers, order.provider)
  const request = topupRequest(order, order.requestId)
  const outcome = await readTopup(
    order.providerStatus === "purchasing"
      ? provider.purchase(request)
      : provider.requery(order.requestId)
  )
  if (outcome === "retry") return
  if (outcome === "invalid") {
    if (order.providerStatus !== "purchasing") return
    await failPurchase(ctx, order, order.requestId)
    return
  }
  await applyProvider(ctx, order.id, outcome)
}

async function applyProvider(
  ctx: JobContext,
  id: string,
  result: TopupResult
): Promise<void> {
  const updated = await recordProviderResult(
    id,
    { status: result.status, ref: result.ref, token: result.token },
    ctx.now
  )
  if (updated === null) return
  if (updated.status === "settling") await settleOrder(ctx, updated)
  if (updated.status === "refunding") await finishRefund(ctx, updated)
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
): Promise<TopupResult | "retry" | "invalid"> {
  try {
    return await purchase
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error
    switch (error.code) {
      case "timeout":
      case "no_response":
      case "unexpected":
      case "upstream":
        return "retry"
      case "invalid":
        return "invalid"
      default: {
        const exhaustive: never = error.code
        throw new Error(`unsupported provider error: ${String(exhaustive)}`, {
          cause: error,
        })
      }
    }
  }
}
