import { enforceDeadlines, requeryPurchasing } from "./jobs/fulfill.ts"
import { expireUnpaidOrders, watchAwaitingPayment } from "./jobs/holds.ts"
import { createInvoices } from "./jobs/invoices.ts"
import { finishRefunds, settlePending } from "./jobs/settle.ts"
import { DEFAULT_HOLD_DEADLINE_MS } from "./lib/hold-window.ts"
import {
  emptyResult,
  type JobContext,
  type RunOnceInput,
  type RunOnceResult,
} from "./types.ts"

export type { WorkerFailure, WorkerProviders, RunOnceResult } from "./types.ts"

export async function runOnce(input: RunOnceInput): Promise<RunOnceResult> {
  const ctx: JobContext = {
    appSecret: input.appSecret,
    fiber: input.fiber,
    providers: input.providers,
    currency: input.currency ?? "Fibt",
    hashAlgorithm: input.hashAlgorithm ?? "ckb_hash",
    holdWindowMs: input.holdWindowMs ?? DEFAULT_HOLD_DEADLINE_MS,
    failoverOrder: input.failoverOrder ?? [],
    seenOrderIds: new Set<string>(),
    now: input.now ?? new Date(),
    result: emptyResult(),
  }

  await expireUnpaidOrders(ctx)
  await watchAwaitingPayment(ctx)
  await requeryPurchasing(ctx)
  await enforceDeadlines(ctx)
  await settlePending(ctx)
  await finishRefunds(ctx)
  await createInvoices(ctx)
  return ctx.result
}
