import {
  claimDemoPayOrders,
  listAwaitingDryRun,
  recordDemoDryRun,
  recordDemoPayFailure,
} from "@workspace/db/worker"

import { runWithConcurrency, type JobContext } from "../types.ts"

const DRY_RUN_RETRY_COOLDOWN_MS = 60_000
const MAX_COOLDOWN_ENTRIES = 500
const MIN_DEMO_MAX_FEE_SHANNONS = 1_000_000n
const dryRunRetryAfter = new Map<string, number>()

function pruneExpiredCooldowns(nowMs: number): string[] {
  const active: string[] = []
  for (const [orderId, retryAt] of dryRunRetryAfter) {
    if (nowMs >= retryAt) {
      dryRunRetryAfter.delete(orderId)
    } else {
      active.push(orderId)
    }
  }
  return active
}

function demoMaxFeeShannons(amountShannons: bigint): bigint {
  const twoPercent = amountShannons / 50n
  return twoPercent > MIN_DEMO_MAX_FEE_SHANNONS
    ? twoPercent
    : MIN_DEMO_MAX_FEE_SHANNONS
}

export async function processDemoBuyer(ctx: JobContext): Promise<void> {
  const buyer = ctx.demoBuyerFiber
  if (buyer === undefined || ctx.currency === "Fibb") return

  const nowMs = ctx.now.getTime()
  const excludeIds = pruneExpiredCooldowns(nowMs)
  const awaitingDryRun = await listAwaitingDryRun(ctx.now, 20, excludeIds)
  await runWithConcurrency(awaitingDryRun, ctx.concurrency, async (order) => {
    if (order.invoiceAddress === null) return
    const retryAt = dryRunRetryAfter.get(order.id)
    if (retryAt !== undefined && nowMs < retryAt) return
    try {
      const preview = await buyer.dryRunPayment(order.invoiceAddress)
      dryRunRetryAfter.delete(order.id)
      await recordDemoDryRun(order.id, {
        feeShannons: preview.feeShannons,
        hops: preview.hopCount,
        now: ctx.now,
      })
    } catch {
      if (dryRunRetryAfter.size >= MAX_COOLDOWN_ENTRIES) {
        const oldest = dryRunRetryAfter.keys().next().value
        if (oldest !== undefined) dryRunRetryAfter.delete(oldest)
      }
      dryRunRetryAfter.set(order.id, nowMs + DRY_RUN_RETRY_COOLDOWN_MS)
    }
  })

  const claimed = await claimDemoPayOrders(ctx.now)
  await runWithConcurrency(claimed, ctx.concurrency, async (order) => {
    if (order.invoiceAddress === null) return
    if (order.asset !== "CKB") {
      try {
        await recordDemoPayFailure(
          order.id,
          `demo buyer only supports CKB orders (received ${order.asset})`,
          ctx.now
        )
      } catch {
        // Non-fatal DB blip during failure recording.
      }
      return
    }
    if (order.amountShannons > ctx.demoBuyerMaxShannons) {
      try {
        await recordDemoPayFailure(
          order.id,
          `order exceeds demo buyer cap of ${ctx.demoBuyerMaxShannons} shannons`,
          ctx.now
        )
      } catch {
        // Non-fatal DB blip during failure recording.
      }
      return
    }
    try {
      const result = await buyer.sendInvoicePayment(order.invoiceAddress, {
        maxFeeShannons: demoMaxFeeShannons(order.amountShannons),
      })
      if (result.status === "Failed") {
        await recordDemoPayFailure(
          order.id,
          result.failedError || "demo buyer payment route failed",
          ctx.now
        )
      }
    } catch (error) {
      try {
        await recordDemoPayFailure(
          order.id,
          error instanceof Error ? error.message : "demo buyer payment failed",
          ctx.now
        )
      } catch {
        // Non-fatal DB blip during failure recording.
      }
    }
  })
}
