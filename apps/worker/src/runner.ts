import { processDemoBuyer } from "./jobs/demo-buyer.ts"
import {
  enforceDeadlines,
  reconcileCaptured,
  requeryPurchasing,
} from "./jobs/fulfill.ts"
import { expireUnpaidOrders, watchAwaitingPayment } from "./jobs/holds.ts"
import { createInvoices } from "./jobs/invoices.ts"
import { finishRefunds, settlePending } from "./jobs/settle.ts"
import { DEFAULT_HOLD_DEADLINE_MS } from "./lib/hold-window.ts"
import {
  emptyResult,
  normalizeConcurrency,
  type JobContext,
  type RunOnceInput,
  type RunOnceResult,
} from "./types.ts"

export type { WorkerFailure, WorkerProviders, RunOnceResult } from "./types.ts"

const DEFAULT_DEMO_BUYER_CAP = 5_000_000_000n

export async function runOnce(input: RunOnceInput): Promise<RunOnceResult> {
  const ctx: JobContext = {
    appSecret: input.appSecret,
    fiber: input.fiber,
    demoBuyerFiber: input.demoBuyerFiber,
    demoBuyerMaxShannons: input.demoBuyerMaxShannons ?? DEFAULT_DEMO_BUYER_CAP,
    providers: input.providers,
    currency: input.currency ?? "Fibt",
    hashAlgorithm: input.hashAlgorithm ?? "ckb_hash",
    holdWindowMs: input.holdWindowMs ?? DEFAULT_HOLD_DEADLINE_MS,
    concurrency: normalizeConcurrency(input.concurrency),
    seenOrderIds: new Set<string>(),
    now: input.now ?? new Date(),
    result: emptyResult(),
  }

  await createInvoices(ctx)
  await expireUnpaidOrders(ctx)
  await watchAwaitingPayment(ctx)
  await requeryPurchasing(ctx)
  await enforceDeadlines(ctx)
  await settlePending(ctx)
  await finishRefunds(ctx)
  await reconcileCaptured(ctx)
  await processDemoBuyer(ctx)
  return ctx.result
}
