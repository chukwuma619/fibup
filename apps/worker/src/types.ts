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

export type RunOnceInput = {
  appSecret: Uint8Array
  fiber: FiberClient
  demoBuyerFiber?: FiberClient
  demoBuyerMaxShannons?: bigint
  providers: WorkerProviders
  currency?: FiberCurrency
  hashAlgorithm?: FiberHashAlgorithm
  holdWindowMs?: number
  failoverOrder?: readonly ProviderName[]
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
  failoverOrder: readonly ProviderName[]
  seenOrderIds: Set<string>
  now: Date
  result: RunOnceResult
}

export async function runEach(
  orders: WorkerOrder[],
  result: RunOnceResult,
  visit: (order: WorkerOrder) => Promise<void>
): Promise<void> {
  for (const order of orders) {
    try {
      await visit(order)
    } catch (error) {
      result.failures.push({
        orderId: order.id,
        message: error instanceof Error ? error.message : "worker step failed",
      })
    }
  }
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
