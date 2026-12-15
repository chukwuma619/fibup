import type { WorkerOrder } from "@workspace/db/worker"
import type {
  FiberClient,
  FiberCurrency,
  FiberHashAlgorithm,
} from "@workspace/fiber"
import type { Provider, ProviderName } from "@workspace/providers"

export type WorkerProviders = Partial<Record<ProviderName, Provider>>

export type WorkerFailure = {
  orderId: string
  message: string
}

export type RunOnceResult = {
  invoicesCreated: number
  purchased: number
  settled: number
  refunded: number
  expired: number
  failures: WorkerFailure[]
}

export const DEFAULT_WORKER_CONCURRENCY = 5
export const MIN_WORKER_CONCURRENCY = 1
export const MAX_WORKER_CONCURRENCY = 8

export type RunOnceInput = {
  appSecret: Uint8Array
  fiber: FiberClient
  demoBuyerFiber?: FiberClient
  demoBuyerMaxShannons?: bigint
  providers: WorkerProviders
  currency?: FiberCurrency
  hashAlgorithm?: FiberHashAlgorithm
  holdWindowMs?: number
  concurrency?: number
  now?: Date
}

export type JobContext = {
  appSecret: Uint8Array
  fiber: FiberClient
  demoBuyerFiber?: FiberClient
  demoBuyerMaxShannons: bigint
  providers: WorkerProviders
  currency: FiberCurrency
  hashAlgorithm: FiberHashAlgorithm
  holdWindowMs: number
  concurrency: number
  seenOrderIds: Set<string>
  now: Date
  result: RunOnceResult
}

export function normalizeConcurrency(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return DEFAULT_WORKER_CONCURRENCY
  }
  return Math.min(
    MAX_WORKER_CONCURRENCY,
    Math.max(MIN_WORKER_CONCURRENCY, Math.floor(value))
  )
}

export async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  visit: (item: T) => Promise<void>
): Promise<void> {
  if (items.length === 0) return
  const limit = Math.min(normalizeConcurrency(concurrency), items.length)
  let nextIndex = 0
  const workers = Array.from({ length: limit }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex
      nextIndex += 1
      await visit(items[index]!)
    }
  })
  await Promise.all(workers)
}

export async function runEach(
  orders: WorkerOrder[],
  result: RunOnceResult,
  visit: (order: WorkerOrder) => Promise<void>,
  concurrency: number = DEFAULT_WORKER_CONCURRENCY
): Promise<void> {
  await runWithConcurrency(orders, concurrency, async (order) => {
    try {
      await visit(order)
    } catch (error) {
      result.failures.push({
        orderId: order.id,
        message: error instanceof Error ? error.message : "worker step failed",
      })
    }
  })
}

export function quoteClosed(order: WorkerOrder, now: Date): boolean {
  return order.quoteExpiresAt.getTime() <= now.getTime()
}

export function holdClosed(order: WorkerOrder, now: Date): boolean {
  return (
    order.holdDeadlineAt !== null &&
    order.holdDeadlineAt.getTime() <= now.getTime()
  )
}

export function providerFor(
  providers: WorkerProviders,
  name: ProviderName
): Provider {
  const provider = providers[name]
  if (provider === undefined) {
    throw new Error(`no ${name} provider is configured`)
  }
  return provider
}

export function emptyResult(): RunOnceResult {
  return {
    invoicesCreated: 0,
    purchased: 0,
    settled: 0,
    refunded: 0,
    expired: 0,
    failures: [],
  }
}
