import {
  claimDemoPayOrders,
  listAwaitingDryRun,
  recordDemoDryRun,
  recordDemoPayFailure,
} from "@workspace/db/worker"

import type { JobContext } from "../types.ts"

export async function processDemoBuyer(ctx: JobContext): Promise<void> {
  const buyer = ctx.demoBuyerFiber
  if (buyer === undefined) return

  const awaitingDryRun = await listAwaitingDryRun()
  for (const order of awaitingDryRun) {
    if (order.invoiceAddress === null) continue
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
  }

  const claimed = await claimDemoPayOrders(ctx.now)
  for (const order of claimed) {
    if (order.invoiceAddress === null) continue
    if (order.amountShannons > ctx.demoBuyerMaxShannons) {
      await recordDemoPayFailure(
        order.id,
        `order exceeds demo buyer cap of ${ctx.demoBuyerMaxShannons} shannons`,
        ctx.now
      )
      continue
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
  }
}
