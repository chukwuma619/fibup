import {
  claimDemoPayOrders,
  listAwaitingDryRun,
  recordDemoDryRun,
  recordDemoPayFailure,
} from "@workspace/db/worker"

import { runWithConcurrency, type JobContext } from "../types.ts"

const DRY_RUN_RETRY_COOLDOWN_MS = 60_000
const MAX_COOLDOWN_ENTRIES = 500
const dryRunRetryAfter = new Map<string, number>()

export async function processDemoBuyer(ctx: JobContext): Promise<void> {
  const buyer = ctx.demoBuyerFiber
  if (buyer === undefined) return

  const nowMs = ctx.now.getTime()
  const awaitingDryRun = await listAwaitingDryRun()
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
    if (order.amountShannons > ctx.demoBuyerMaxShannons) {
      await recordDemoPayFailure(
        order.id,
        `order exceeds demo buyer cap of ${ctx.demoBuyerMaxShannons} shannons`,
        ctx.now
      )
      return
    }
    try {
      const result = await buyer.sendInvoicePayment(order.invoiceAddress)
      if (result.status === "Failed") {
        await recordDemoPayFailure(
          order.id,
          "demo buyer payment route failed",
          ctx.now
        )
      }
    } catch (error) {
      await recordDemoPayFailure(
        order.id,
        error instanceof Error ? error.message : "demo buyer payment failed",
        ctx.now
      )
    }
  })
}
