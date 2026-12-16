import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { closeDb, createDb, setDb } from "@workspace/db"
import { listenOrderEvents } from "@workspace/db/events"
import { getWorkerOrderByRequestId } from "@workspace/db/worker"
import { FiberClient } from "@workspace/fiber"
import { fromMinorUnits } from "@workspace/pricing"
import { MockProvider, type TopupRequest } from "@workspace/providers"

import { readWorkerConfig } from "./config.ts"
import { refreshLiquidity } from "./jobs/liquidity.ts"
import { refreshPrice } from "./jobs/prices.ts"
import {
  createRefreshScheduleState,
  type RefreshScheduleState,
} from "./lib/backoff.ts"
import { runOnce, type WorkerProviders } from "./runner.ts"

export type PassWakeReason = "timer" | "notify" | "stop"

export type WorkerLoopController = {
  notify: () => void
  stop: () => void
}

export type WorkerLoopInput = {
  pollMs: number
  runOrderPass: () => Promise<void>
  runPriceRefresh: (state: RefreshScheduleState) => Promise<void>
  runLiquidityRefresh: (state: RefreshScheduleState) => Promise<void>
  onReady?: (controller: WorkerLoopController) => void
  cleanup?: () => Promise<void>
  closeResources?: () => Promise<void>
}

export async function runWorkerLoop(input: WorkerLoopInput): Promise<void> {
  const priceState = createRefreshScheduleState()
  const liquidityState = createRefreshScheduleState()

  let stopped = false
  let notifyPending = false
  let wakeWaiter: ((reason: PassWakeReason) => void) | null = null
  const inFlight: {
    price: Promise<void> | null
    liquidity: Promise<void> | null
  } = {
    price: null,
    liquidity: null,
  }

  function wake(reason: "notify" | "stop"): void {
    const resolve = wakeWaiter
    if (resolve !== null) {
      wakeWaiter = null
      resolve(reason)
      return
    }
    if (reason === "notify") {
      notifyPending = true
    }
  }

  function waitNextPass(ms: number): Promise<PassWakeReason> {
    if (stopped) return Promise.resolve("stop")
    if (notifyPending) {
      notifyPending = false
      return Promise.resolve("notify")
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (wakeWaiter === finish) wakeWaiter = null
        resolve("timer")
      }, ms)
      function finish(reason: PassWakeReason): void {
        clearTimeout(timer)
        resolve(reason)
      }
      wakeWaiter = finish
    })
  }

  let lastRefreshLaunchMs = 0

  function launchBackgroundRefreshes(): void {
    lastRefreshLaunchMs = Date.now()
    if (inFlight.price === null) {
      inFlight.price = input
        .runPriceRefresh(priceState)
        .catch((error) => {
          console.error(
            error instanceof Error ? error.message : "price poll failed"
          )
        })
        .finally(() => {
          inFlight.price = null
        })
    }

    if (inFlight.liquidity === null) {
      inFlight.liquidity = input
        .runLiquidityRefresh(liquidityState)
        .catch((error) => {
          console.error(
            error instanceof Error ? error.message : "liquidity poll failed"
          )
        })
        .finally(() => {
          inFlight.liquidity = null
        })
    }
  }

  input.onReady?.({
    notify: () => wake("notify"),
    stop: () => {
      stopped = true
      wake("stop")
    },
  })

  try {
    let wakeReason: PassWakeReason = "timer"
    while (!stopped) {
      try {
        await input.runOrderPass()
      } catch (error) {
        console.error(
          error instanceof Error ? error.message : "order pass failed"
        )
      }

      if (
        !stopped &&
        (wakeReason === "timer" ||
          Date.now() - lastRefreshLaunchMs >= input.pollMs)
      ) {
        launchBackgroundRefreshes()
      }

      if (!stopped) {
        wakeReason = await waitNextPass(input.pollMs)
      }
    }
  } finally {
    await input.cleanup?.()
    const pending: Promise<void>[] = []
    if (inFlight.price !== null) pending.push(inFlight.price)
    if (inFlight.liquidity !== null) pending.push(inFlight.liquidity)
    if (pending.length > 0) {
      await Promise.allSettled(pending)
    }
    await input.closeResources?.()
  }
}

async function main(): Promise<void> {
  loadRepoEnv()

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
          amount: fromMinorUnits(order.amountMinor),
          currency: order.currency,
          requestId: order.requestId,
        }
        if (order.variationCode !== null) {
          request.variationCode = order.variationCode
        }
        return request
      },
    }),
  }

  let controller: WorkerLoopController | null = null
  let stopRequested = false

  function handleStop(): void {
    stopRequested = true
    controller?.stop()
  }

  process.on("SIGINT", handleStop)
  process.on("SIGTERM", handleStop)

  let listenerClosed = false
  let eventListener: { close: () => Promise<void> } | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let reconnectAttempt = 0

  async function connectOrderListener(): Promise<void> {
    if (listenerClosed) return
    try {
      const handle = await listenOrderEvents(
        config.databaseUrl,
        (event) => {
          if (event.kind === "created" || event.status === "awaiting_payment") {
            controller?.notify()
          }
        },
        {
          onConnect: () => {
            reconnectAttempt = 0
          },
          onError: (error) => {
            console.error(
              error instanceof Error
                ? error.message
                : "order event listener error"
            )
          },
          onDisconnect: (error) => {
            eventListener = null
            if (listenerClosed) return
            console.error(
              `Order event listener disconnected; reconnecting: ${
                error instanceof Error ? error.message : "connection closed"
              }`
            )
            scheduleListenerReconnect()
          },
        }
      )
      if (listenerClosed) {
        await handle.close()
        return
      }
      eventListener = handle
      reconnectAttempt = 0
    } catch (error) {
      console.error(
        `Postgres LISTEN unavailable, falling back to polling: ${
          error instanceof Error ? error.message : "listener failed"
        }`
      )
      if (!listenerClosed) {
        scheduleListenerReconnect()
      }
    }
  }

  function scheduleListenerReconnect(): void {
    if (listenerClosed || reconnectTimer !== null) return
    const delayMs = Math.min(15_000, 500 * 2 ** Math.min(reconnectAttempt, 6))
    reconnectAttempt += 1
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      void connectOrderListener()
    }, delayMs)
  }

  await connectOrderListener()

  console.info(
    `Fibup worker polling ${config.fiberRpcUrl} every ${config.pollMs}ms (hold=${config.holdDeadlineMs}ms, concurrency=${config.concurrency})`
  )

  await runWorkerLoop({
    pollMs: config.pollMs,
    onReady: (loopController) => {
      controller = loopController
      if (stopRequested) {
        loopController.stop()
      }
    },
    runOrderPass: async () => {
      const result = await runOnce({
        appSecret: config.appSecret,
        fiber,
        demoBuyerFiber,
        demoBuyerMaxShannons: config.demoBuyerMaxShannons,
        providers,
        currency: config.currency,
        hashAlgorithm: config.hashAlgorithm,
        holdWindowMs: config.holdDeadlineMs,
        concurrency: config.concurrency,
        now: new Date(),
      })
      for (const failure of result.failures) {
        console.error(`${failure.orderId}: ${failure.message}`)
      }
    },
    runPriceRefresh: async (state) => {
      const price = await refreshPrice({
        apiKey: config.coinGeckoApiKey,
        now: new Date(),
        state,
      })
      if (price.status === "stale" && price.error !== undefined) {
        console.error(
          `cached price is too old; quotes stay closed (${price.error})`
        )
      } else if (price.error !== undefined) {
        console.warn(`price poll failed; using cached tick: ${price.error}`)
      }
    },
    runLiquidityRefresh: async (state) => {
      const liquidity = await refreshLiquidity({
        fiber,
        now: new Date(),
        state,
      })
      if (liquidity.status === "error" && liquidity.error !== undefined) {
        console.warn(`liquidity poll failed: ${liquidity.error}`)
      }
    },
    cleanup: async () => {
      listenerClosed = true
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer)
        reconnectTimer = null
      }
      await eventListener?.close()
    },
    closeResources: async () => {
      await closeDb()
    },
  })
}

if (import.meta.main) {
  await main()
}

function loadRepoEnv(): void {
  const path = resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env")
  if (!existsSync(path)) return
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim()
    if (trimmed.length === 0 || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    if ((process.env[key] ?? "").trim() !== "") continue
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    process.env[key] = value
  }
}
