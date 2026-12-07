import { closeDb, createDb, setDb } from "@workspace/db"
import { listenOrderEvents } from "@workspace/db/events"
import { getWorkerOrderByRequestId } from "@workspace/db/worker"
import { FiberClient } from "@workspace/fiber"
import {
  MockProvider,
  VtpassProvider,
  type TopupRequest,
} from "@workspace/providers"

import { readWorkerConfig } from "./config.ts"
import { refreshLiquidity } from "./jobs/liquidity.ts"
import { refreshPrice } from "./jobs/prices.ts"
import { runOnce, type WorkerProviders } from "./runner.ts"

const config = readWorkerConfig(process.env)
setDb(createDb(config.databaseUrl))

const fiber = new FiberClient(config.fiberRpcUrl)
const demoBuyerFiber = config.demoBuyerFiberRpcUrl
  ? new FiberClient(config.demoBuyerFiberRpcUrl)
  : undefined
const providers: WorkerProviders = {
  mock: new MockProvider({
    resolveRequest: async (requestId): Promise<TopupRequest | null> => {
      const order = await getWorkerOrderByRequestId(requestId)
      if (order === null || order.requestId === null) return null
      const request: TopupRequest = {
        product: order.product,
        network: order.network,
        recipient: order.recipient,
        amountNgn: order.amountNgn,
        requestId: order.requestId,
      }
      if (order.variationCode !== null) {
        request.variationCode = order.variationCode
      }
      return request
    },
  }),
}
if (config.vtpass !== undefined) {
  providers.vtpass = new VtpassProvider(config.vtpass.keys, {
    baseUrl: config.vtpass.baseUrl,
  })
}

let stopped = false
let wakeWaiter: (() => void) | null = null

function wake(): void {
  const resolve = wakeWaiter
  wakeWaiter = null
  resolve?.()
}

function stop(): void {
  stopped = true
  wake()
}

process.on("SIGINT", stop)
process.on("SIGTERM", stop)

let eventListener: { close: () => Promise<void> } | null = null
try {
  eventListener = await listenOrderEvents(
    config.databaseUrl,
    () => wake(),
    (error) => {
      console.error(
        error instanceof Error ? error.message : "order event listener error"
      )
    }
  )
} catch (error) {
  console.error(
    `Postgres LISTEN unavailable, falling back to polling: ${
      error instanceof Error ? error.message : "listener failed"
    }`
  )
}

console.info(
  `Fibup worker polling ${config.fiberRpcUrl} every ${config.pollMs}ms (hold=${config.holdDeadlineMs}ms)`
)

try {
  while (!stopped) {
    try {
      const price = await refreshPrice({
        apiKey: config.coinGeckoApiKey,
        now: new Date(),
      })
      if (price.status === "stale") {
        console.error(
          `price tick is older than 5 minutes; quotes stay closed (${price.error ?? "unknown error"})`
        )
      } else if (price.error !== undefined) {
        console.warn(`price poll failed; using cached tick: ${price.error}`)
      }
    } catch (error) {
      console.error(
        error instanceof Error ? error.message : "price poll failed"
      )
    }

    try {
      const liquidity = await refreshLiquidity({ fiber, now: new Date() })
      if (liquidity.status === "error" && liquidity.error !== undefined) {
        console.warn(`liquidity poll failed: ${liquidity.error}`)
      }
    } catch (error) {
      console.error(
        error instanceof Error ? error.message : "liquidity poll failed"
      )
    }

    try {
      const result = await runOnce({
        appSecret: config.appSecret,
        fiber,
        demoBuyerFiber,
        demoBuyerMaxShannons: config.demoBuyerMaxShannons,
        providers,
        currency: config.currency,
        hashAlgorithm: config.hashAlgorithm,
        holdWindowMs: config.holdDeadlineMs,
        failoverOrder: config.failoverProviders,
        now: new Date(),
      })
      for (const failure of result.failures) {
        console.error(`${failure.orderId}: ${failure.message}`)
      }
    } catch (error) {
      console.error(
        error instanceof Error ? error.message : "order pass failed"
      )
    }

    if (!stopped) {
      await waitNextPass(config.pollMs)
    }
  }
} finally {
  await eventListener?.close()
  await closeDb()
}

function waitNextPass(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (wakeWaiter === finish) wakeWaiter = null
      resolve()
    }, ms)
    function finish(): void {
      clearTimeout(timer)
      resolve()
    }
    wakeWaiter = finish
  })
}
