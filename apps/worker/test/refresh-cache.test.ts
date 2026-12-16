import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test"

import type { TestDatabase } from "@workspace/db/testing"
import { insertPriceTick, upsertNodeLiquidity } from "@workspace/db/worker"
import { FiberClient } from "@workspace/fiber"
import {
  BINANCE_CKBUSDT_URL,
  COINGECKO_PRICE_URL,
  MAX_TICK_AGE_MS,
  PRICE_CACHE_MS,
  type PriceFetch,
} from "@workspace/pricing"

import { runWorkerLoop, type WorkerLoopController } from "../src/index.ts"
import {
  DEFAULT_LIQUIDITY_INTERVAL_MS,
  refreshLiquidity,
} from "../src/jobs/liquidity.ts"
import { refreshPrice } from "../src/jobs/prices.ts"
import {
  createRefreshScheduleState,
  nextRefreshBackoffAt,
  REFRESH_BACKOFF_BASE_MS,
  REFRESH_BACKOFF_MAX_MS,
} from "../src/lib/backoff.ts"
import { FiberNode, openDatabase, QUOTED_AT } from "./support.ts"

let database: TestDatabase
let queryLog: string[] = []

function healthyPriceFetch(counter?: { calls: number }): PriceFetch {
  return async (url: string): Promise<Response> => {
    if (counter !== undefined) counter.calls += 1
    if (url === COINGECKO_PRICE_URL) {
      return Response.json({
        "nervos-network": {
          usd: 0.004,
          ngn: 6.4,
          ghs: 0.048,
          kes: 0.516,
          gbp: 0.00316,
          eur: 0.00368,
        },
      })
    }
    if (url === BINANCE_CKBUSDT_URL) {
      return Response.json({
        symbol: "CKBUSDT",
        price: "0.004",
      })
    }
    throw new Error(`unexpected URL ${url}`)
  }
}

function failingPriceFetch(counter?: { calls: number }): PriceFetch {
  return async (): Promise<Response> => {
    if (counter !== undefined) counter.calls += 1
    throw new TypeError("upstream timeout")
  }
}

function failingFiberClient(counter?: { calls: number }): FiberClient {
  return new FiberClient("http://127.0.0.1:8227", async () => {
    if (counter !== undefined) counter.calls += 1
    throw new TypeError("fiber rpc timeout")
  })
}

function countCacheCheckSelects(
  table: "price_ticks" | "node_liquidity"
): number {
  return queryLog.filter((sql) => {
    const normalized = sql.toLowerCase()
    return normalized.includes("select ") && normalized.includes(`"${table}"`)
  }).length
}

beforeAll(async () => {
  database = await openDatabase()
  const originalQuery = database.client.query.bind(database.client)
  database.client.query = ((sql: string, ...rest: unknown[]) => {
    queryLog.push(sql)
    return (originalQuery as (...args: unknown[]) => unknown)(sql, ...rest)
  }) as typeof database.client.query
})

afterAll(async () => {
  await database.close()
})

beforeEach(async () => {
  await database.reset()
  queryLog = []
})

describe("nextRefreshBackoffAt", () => {
  test("doubles from 5s up to a 60s cap", () => {
    const base = QUOTED_AT.getTime()
    expect(nextRefreshBackoffAt(1, QUOTED_AT).getTime() - base).toBe(
      REFRESH_BACKOFF_BASE_MS
    )
    expect(nextRefreshBackoffAt(2, QUOTED_AT).getTime() - base).toBe(10_000)
    expect(nextRefreshBackoffAt(3, QUOTED_AT).getTime() - base).toBe(20_000)
    expect(nextRefreshBackoffAt(4, QUOTED_AT).getTime() - base).toBe(40_000)
    expect(nextRefreshBackoffAt(5, QUOTED_AT).getTime() - base).toBe(
      REFRESH_BACKOFF_MAX_MS
    )
    expect(nextRefreshBackoffAt(12, QUOTED_AT).getTime() - base).toBe(
      REFRESH_BACKOFF_MAX_MS
    )
  })
})

describe("refreshPrice in-memory cache and backoff", () => {
  test("seeds cache from Postgres on cold start, skips DB while warm, and refetches on expiry", async () => {
    await insertPriceTick({
      coingeckoUsd: 0.004,
      coingeckoNgn: 6.4,
      binanceCkbUsdt: 0.004,
      fetchedAt: QUOTED_AT,
    })
    queryLog = []

    const state = createRefreshScheduleState()
    const upstream = { calls: 0 }
    const fetchImpl = healthyPriceFetch(upstream)

    const cold = await refreshPrice({
      apiKey: "test-key",
      fetchImpl,
      now: new Date(QUOTED_AT.getTime() + 10_000),
      state,
    })
    expect(cold).toEqual({ status: "cached" })
    expect(countCacheCheckSelects("price_ticks")).toBe(1)
    expect(upstream.calls).toBe(0)
    expect(state.nextRefreshAtMs).toBe(QUOTED_AT.getTime() + PRICE_CACHE_MS)

    const warm = await refreshPrice({
      apiKey: "test-key",
      fetchImpl,
      now: new Date(QUOTED_AT.getTime() + 30_000),
      state,
    })
    expect(warm).toEqual({ status: "cached" })
    expect(countCacheCheckSelects("price_ticks")).toBe(1)
    expect(upstream.calls).toBe(0)

    const expiredAt = new Date(QUOTED_AT.getTime() + PRICE_CACHE_MS)
    const refetched = await refreshPrice({
      apiKey: "test-key",
      fetchImpl,
      now: expiredAt,
      state,
    })
    expect(refetched).toEqual({ status: "stored" })
    expect(countCacheCheckSelects("price_ticks")).toBe(2)
    expect(upstream.calls).toBe(2)
    expect(state.nextRefreshAtMs).toBe(expiredAt.getTime() + PRICE_CACHE_MS)
  })

  test("applies exponential backoff on failure, resets on recovery, and reports stale after MAX_TICK_AGE_MS", async () => {
    await insertPriceTick({
      coingeckoUsd: 0.004,
      coingeckoNgn: 6.4,
      binanceCkbUsdt: 0.004,
      fetchedAt: QUOTED_AT,
    })
    queryLog = []

    const state = createRefreshScheduleState()
    const failCounter = { calls: 0 }
    const failFetch = failingPriceFetch(failCounter)

    // Tick is older than PRICE_CACHE_MS but still within MAX_TICK_AGE_MS
    const t0 = new Date(QUOTED_AT.getTime() + PRICE_CACHE_MS + 1_000)
    const firstFail = await refreshPrice({
      apiKey: "test-key",
      fetchImpl: failFetch,
      now: t0,
      state,
    })
    expect(firstFail.status).toBe("cached")
    expect(firstFail.error).toContain("upstream timeout")
    expect(state.consecutiveFailures).toBe(1)
    expect(state.nextRefreshAtMs).toBe(t0.getTime() + 5_000)

    // Inside 5s backoff window -> skipped with no DB query and no upstream call
    const queriesBeforeSkip = countCacheCheckSelects("price_ticks")
    const callsBeforeSkip = failCounter.calls
    const skipped = await refreshPrice({
      apiKey: "test-key",
      fetchImpl: failFetch,
      now: new Date(t0.getTime() + 4_000),
      state,
    })
    expect(skipped).toEqual({ status: "cached" })
    expect(countCacheCheckSelects("price_ticks")).toBe(queriesBeforeSkip)
    expect(failCounter.calls).toBe(callsBeforeSkip)

    // After 5s backoff -> 2nd failure sets 10s backoff
    const t1 = new Date(t0.getTime() + 5_000)
    const secondFail = await refreshPrice({
      apiKey: "test-key",
      fetchImpl: failFetch,
      now: t1,
      state,
    })
    expect(secondFail.status).toBe("cached")
    expect(secondFail.error).toBeDefined()
    expect(state.consecutiveFailures).toBe(2)
    expect(state.nextRefreshAtMs).toBe(t1.getTime() + 10_000)

    // Past MAX_TICK_AGE_MS -> returns stale while continuing backoff
    const staleNow = new Date(QUOTED_AT.getTime() + MAX_TICK_AGE_MS + 1_000)
    const staleFail = await refreshPrice({
      apiKey: "test-key",
      fetchImpl: failFetch,
      now: staleNow,
      state,
    })
    expect(staleFail.status).toBe("stale")
    expect(staleFail.error).toContain("upstream timeout")
    expect(state.consecutiveFailures).toBe(3)
    expect(state.nextRefreshAtMs).toBe(staleNow.getTime() + 20_000)

    // Recovery after backoff resets consecutiveFailures and restores 60s window
    const recoverNow = new Date(staleNow.getTime() + 20_000)
    const recovered = await refreshPrice({
      apiKey: "test-key",
      fetchImpl: healthyPriceFetch(),
      now: recoverNow,
      state,
    })
    expect(recovered).toEqual({ status: "stored" })
    expect(state.consecutiveFailures).toBe(0)
    expect(state.nextRefreshAtMs).toBe(recoverNow.getTime() + PRICE_CACHE_MS)
  })
})

describe("refreshLiquidity in-memory cache and backoff", () => {
  test("seeds cache from Postgres on cold start, skips DB while warm, and refetches on expiry", async () => {
    await upsertNodeLiquidity({
      asset: "CKB",
      maxInboundShannons: 1_000_000_000n,
      totalInboundShannons: 1_000_000_000n,
      totalOutboundShannons: 100_000_000n,
      readyChannels: 1,
      checkedAt: QUOTED_AT,
    })
    queryLog = []

    const node = new FiberNode()
    const fiber = node.client()
    const state = createRefreshScheduleState()

    const cold = await refreshLiquidity({
      fiber,
      now: new Date(QUOTED_AT.getTime() + 5_000),
      state,
    })
    expect(cold).toEqual({ status: "cached" })
    expect(countCacheCheckSelects("node_liquidity")).toBe(1)
    expect(node.calls).toHaveLength(0)
    expect(state.nextRefreshAtMs).toBe(
      QUOTED_AT.getTime() + DEFAULT_LIQUIDITY_INTERVAL_MS
    )

    const warm = await refreshLiquidity({
      fiber,
      now: new Date(QUOTED_AT.getTime() + 20_000),
      state,
    })
    expect(warm).toEqual({ status: "cached" })
    expect(countCacheCheckSelects("node_liquidity")).toBe(1)
    expect(node.calls).toHaveLength(0)

    const expiredAt = new Date(
      QUOTED_AT.getTime() + DEFAULT_LIQUIDITY_INTERVAL_MS
    )
    const refetched = await refreshLiquidity({
      fiber,
      now: expiredAt,
      state,
    })
    expect(refetched).toEqual({ status: "stored" })
    expect(countCacheCheckSelects("node_liquidity")).toBe(2)
    expect(node.calls).toHaveLength(1)
    expect(state.nextRefreshAtMs).toBe(
      expiredAt.getTime() + DEFAULT_LIQUIDITY_INTERVAL_MS
    )
  })

  test("applies exponential backoff on RPC failure and resets on recovery", async () => {
    const failCounter = { calls: 0 }
    const badFiber = failingFiberClient(failCounter)
    const state = createRefreshScheduleState()

    const first = await refreshLiquidity({
      fiber: badFiber,
      now: QUOTED_AT,
      state,
    })
    expect(first.status).toBe("error")
    expect(first.error).toContain("fiber rpc timeout")
    expect(state.consecutiveFailures).toBe(1)
    expect(state.nextRefreshAtMs).toBe(QUOTED_AT.getTime() + 5_000)
    expect(failCounter.calls).toBe(1)

    // Skipped during 5s backoff
    const queriesBeforeSkip = countCacheCheckSelects("node_liquidity")
    const skipped = await refreshLiquidity({
      fiber: badFiber,
      now: new Date(QUOTED_AT.getTime() + 4_000),
      state,
    })
    expect(skipped).toEqual({ status: "cached" })
    expect(countCacheCheckSelects("node_liquidity")).toBe(queriesBeforeSkip)
    expect(failCounter.calls).toBe(1)

    // 2nd failure sets 10s backoff
    const t1 = new Date(QUOTED_AT.getTime() + 5_000)
    const second = await refreshLiquidity({
      fiber: badFiber,
      now: t1,
      state,
    })
    expect(second.status).toBe("error")
    expect(state.consecutiveFailures).toBe(2)
    expect(state.nextRefreshAtMs).toBe(t1.getTime() + 10_000)
    expect(failCounter.calls).toBe(2)

    // Recovery resets backoff
    const node = new FiberNode()
    const t2 = new Date(t1.getTime() + 10_000)
    const recovered = await refreshLiquidity({
      fiber: node.client(),
      now: t2,
      state,
    })
    expect(recovered).toEqual({ status: "stored" })
    expect(state.consecutiveFailures).toBe(0)
    expect(state.nextRefreshAtMs).toBe(
      t2.getTime() + DEFAULT_LIQUIDITY_INTERVAL_MS
    )
  })
})

describe("30-tick query-count and outage backoff verification", () => {
  test("drops healthy Postgres cache-check queries from 60 to 3 per minute across 30 2-second ticks", async () => {
    const node = new FiberNode()
    const fiber = node.client()
    const fetchImpl = healthyPriceFetch()

    // Before (stateless fallback, omitting state): 30 ticks -> 60 cache-check SELECTs
    for (let tick = 0; tick < 30; tick += 1) {
      const now = new Date(QUOTED_AT.getTime() + tick * 2_000)
      await refreshPrice({ apiKey: "test-key", fetchImpl, now })
      await refreshLiquidity({ fiber, now })
    }
    const statelessQueries =
      countCacheCheckSelects("price_ticks") +
      countCacheCheckSelects("node_liquidity")
    expect(statelessQueries).toBe(60)

    // Reset DB and query log for the stateful run
    await database.reset()
    queryLog = []

    const priceState = createRefreshScheduleState()
    const liquidityState = createRefreshScheduleState()

    // After (with in-memory RefreshScheduleState): 30 ticks -> 3 cache-check SELECTs (1 price + 2 liquidity)
    for (let tick = 0; tick < 30; tick += 1) {
      const now = new Date(QUOTED_AT.getTime() + tick * 2_000)
      await refreshPrice({
        apiKey: "test-key",
        fetchImpl,
        now,
        state: priceState,
      })
      await refreshLiquidity({ fiber, now, state: liquidityState })
    }
    const priceSelects = countCacheCheckSelects("price_ticks")
    const liquiditySelects = countCacheCheckSelects("node_liquidity")
    expect(priceSelects).toBe(1)
    expect(liquiditySelects).toBe(2)
    expect(priceSelects + liquiditySelects).toBe(3)
  })

  test("bounds upstream retries during a 1-minute outage via exponential backoff", async () => {
    const priceCounter = { calls: 0 }
    const fiberCounter = { calls: 0 }
    const failFetch = failingPriceFetch(priceCounter)
    const badFiber = failingFiberClient(fiberCounter)
    const priceState = createRefreshScheduleState()
    const liquidityState = createRefreshScheduleState()

    for (let tick = 0; tick < 30; tick += 1) {
      const now = new Date(QUOTED_AT.getTime() + tick * 2_000)
      await refreshPrice({
        apiKey: "test-key",
        fetchImpl: failFetch,
        now,
        state: priceState,
      })
      await refreshLiquidity({
        fiber: badFiber,
        now,
        state: liquidityState,
      })
    }

    // Backoff schedule at 2s ticks: t=0s (5s), t=6s (10s), t=16s (20s), t=36s (40s) -> 4 attempts in 60s
    expect(priceState.consecutiveFailures).toBe(4)
    expect(liquidityState.consecutiveFailures).toBe(4)
    expect(fiberCounter.calls).toBe(4)
    // fetchVerifiedTick calls CoinGecko and Binance in parallel per attempt (2 calls × 4 attempts)
    expect(priceCounter.calls).toBe(8)
  })
})

describe("runWorkerLoop decoupling and graceful shutdown", () => {
  test("runs runOnce immediately on NOTIFY while upstream refreshes are blocked, guards overlapping refreshes, and awaits in-flight refreshes before closing DB", async () => {
    let controller: WorkerLoopController | null = null
    let orderPasses = 0
    let priceLaunches = 0
    let liquidityLaunches = 0
    const events: string[] = []

    let releasePrice!: () => void
    const priceGate = new Promise<void>((resolve) => {
      releasePrice = resolve
    })
    let releaseLiquidity!: () => void
    const liquidityGate = new Promise<void>((resolve) => {
      releaseLiquidity = resolve
    })

    let resolveSecondOrderPass!: () => void
    const secondOrderPassDone = new Promise<void>((resolve) => {
      resolveSecondOrderPass = resolve
    })

    const loopPromise = runWorkerLoop({
      pollMs: 25,
      onReady: (c) => {
        controller = c
      },
      runOrderPass: async () => {
        orderPasses += 1
        events.push(`order:${orderPasses}`)
        if (orderPasses === 2) {
          resolveSecondOrderPass()
        }
      },
      runPriceRefresh: async () => {
        priceLaunches += 1
        events.push(`price:start:${priceLaunches}`)
        await priceGate
        events.push(`price:end:${priceLaunches}`)
      },
      runLiquidityRefresh: async () => {
        liquidityLaunches += 1
        events.push(`liquidity:start:${liquidityLaunches}`)
        await liquidityGate
        events.push(`liquidity:end:${liquidityLaunches}`)
      },
      cleanup: async () => {
        events.push("cleanup")
      },
      closeResources: async () => {
        events.push("closeDb")
      },
    })

    // Let pass 1 run and start the slow background refreshes
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(orderPasses).toBe(1)
    expect(priceLaunches).toBe(1)
    expect(liquidityLaunches).toBe(1)
    // Order pass 1 ran before background refreshes started
    expect(events[0]).toBe("order:1")

    // Trigger a NOTIFY wake-up while both refreshes are still hung
    const notifyStartedAt = Date.now()
    controller!.notify()
    await secondOrderPassDone
    const notifyLatencyMs = Date.now() - notifyStartedAt

    expect(orderPasses).toBe(2)
    // NOTIFY woke runOnce promptly without waiting for priceGate or liquidityGate
    expect(notifyLatencyMs).toBeLessThan(100)
    // Neither refresh was re-launched on NOTIFY
    expect(priceLaunches).toBe(1)
    expect(liquidityLaunches).toBe(1)

    // Wait for at least one timer tick (25ms) to verify in-flight guards prevent overlapping launches
    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(orderPasses).toBeGreaterThanOrEqual(3)
    expect(priceLaunches).toBe(1)
    expect(liquidityLaunches).toBe(1)

    // Stop the worker while refreshes are still in flight
    controller!.stop()
    await new Promise((resolve) => setTimeout(resolve, 10))
    // closeDb must NOT have been called yet because in-flight refreshes have not settled
    expect(events).not.toContain("closeDb")

    // Now release the hung refreshes and verify loop drains them before closeDb
    releasePrice()
    releaseLiquidity()
    await loopPromise

    const closeDbIndex = events.indexOf("closeDb")
    expect(closeDbIndex).toBeGreaterThan(events.indexOf("price:end:1"))
    expect(closeDbIndex).toBeGreaterThan(events.indexOf("liquidity:end:1"))
  })
})
