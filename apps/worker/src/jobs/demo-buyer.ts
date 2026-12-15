import {
  claimDemoPayOrders,
  listAwaitingDryRun,
  recordDemoDryRun,
  recordDemoPayFailure,
} from "@workspace/db/worker"

import { runWithConcurrency, type JobContext } from "../types.ts"

export async function processDemoBuyer(ctx: JobContext): Promise<void> {
  const buyer = ctx.demoBuyerFiber
  if (buyer === undefined) return

  const awaitingDryRun = await listAwaitingDryRun()
  await runWithConcurrency(awaitingDryRun, ctx.concurrency, async (order) => {
    if (order.invoiceAddress === null) return
    try {
      const preview = await buyer.dryRunPayment(order.invoiceAddress)
      await recordDemoDryRun(order.id, {
        feeShannons: preview.feeShannons,
        hops: preview.hopCount,
        now: ctx.now,
      })
    } catch {
      // Routing preview is best-effort; invoice can still be paid directly.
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
