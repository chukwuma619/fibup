import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test"

import { user } from "@workspace/db/schema"
import type { TestDatabase } from "@workspace/db/testing"
import { getDb } from "@workspace/db/web"
import {
  claimCreatingInvoices,
  getWorkerOrder,
  listByStatus,
  type WorkerOrder,
} from "@workspace/db/worker"
import { QUOTE_TTL_MS } from "@workspace/pricing"

import { readWorkerConfig } from "../src/config.ts"
import { expireUnpaidOrders, watchAwaitingPayment } from "../src/jobs/holds.ts"
import { createInvoices } from "../src/jobs/invoices.ts"
import { DEFAULT_HOLD_DEADLINE_MS } from "../src/lib/hold-window.ts"
import { runOnce } from "../src/runner.ts"
import {
  DEFAULT_WORKER_CONCURRENCY,
  emptyResult,
  type JobContext,
} from "../src/types.ts"
import {
  APP_SECRET,
  FiberNode,
  QUOTED_AT,
  RecordingProvider,
  openDatabase,
  placeOrder,
} from "./support.ts"

let database: TestDatabase

beforeAll(async () => {
  database = await openDatabase()
})

afterAll(async () => {
  await database.close()
})

beforeEach(async () => {
  await database.reset()
})

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function recipientPhone(index: number): string {
  return `080${String(10_000_000 + index).slice(0, 8)}`
}

async function placeBuyerOrder(
  index: number,
  now = QUOTED_AT
): Promise<WorkerOrder> {
  const userId = `buyer-${index}`
  await getDb()
    .insert(user)
    .values({
      id: userId,
      name: `Buyer ${index}`,
      email: `buyer-${index}@example.com`,
      emailVerified: true,
    })
    .onConflictDoNothing()
  return placeOrder(recipientPhone(index), now, "mock", { userId })
}

const VALID_BASE_ENV: Record<string, string> = {
  WORKER_DATABASE_URL: "postgres://user:pass@localhost:5432/fibup",
  APP_SECRET: "01".repeat(32),
  COINGECKO_API_KEY: "test-key",
}

describe("worker concurrency config", () => {
  test("defaults WORKER_CONCURRENCY to 5 and enforces safe range 1..8", () => {
    expect(readWorkerConfig(VALID_BASE_ENV).concurrency).toBe(
      DEFAULT_WORKER_CONCURRENCY
    )
    expect(
      readWorkerConfig({ ...VALID_BASE_ENV, WORKER_CONCURRENCY: "1" })
        .concurrency
    ).toBe(1)
    expect(
      readWorkerConfig({ ...VALID_BASE_ENV, WORKER_CONCURRENCY: "8" })
        .concurrency
    ).toBe(8)

    for (const invalid of ["0", "-1", "9", "10", "2.5", "abc"]) {
      expect(() =>
        readWorkerConfig({ ...VALID_BASE_ENV, WORKER_CONCURRENCY: invalid })
      ).toThrow(/WORKER_CONCURRENCY/)
    }
  })
})

describe("invoice prioritization and batch claiming", () => {
  test("claims up to 20 valid creating_invoice orders in one query and skips expired quotes", async () => {
    const expiredAt = new Date(QUOTED_AT.getTime() - QUOTE_TTL_MS - 1_000)
    const expiredOrder = await placeBuyerOrder(0, expiredAt)

    for (let i = 1; i <= 22; i += 1) {
      await placeBuyerOrder(i, QUOTED_AT)
    }

    const firstBatch = await claimCreatingInvoices(QUOTED_AT, 20)
    expect(firstBatch).toHaveLength(20)
    expect(firstBatch.some((order) => order.id === expiredOrder.id)).toBe(false)

    const secondBatch = await claimCreatingInvoices(QUOTED_AT, 20)
    expect(secondBatch).toHaveLength(2)
    expect(secondBatch.some((order) => order.id === expiredOrder.id)).toBe(
      false
    )
  })

  test("runs createInvoices before watchAwaitingPayment and deduplicates newly invoiced orders", async () => {
    const existing = await placeOrder(recipientPhone(1), QUOTED_AT)
    const node = new FiberNode()
    const provider = new RecordingProvider()

    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })

    const fresh = await placeOrder(recipientPhone(2), QUOTED_AT)
    node.calls.length = 0

    const result = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })

    expect(result.invoicesCreated).toBe(1)
    const methods = node.calls.map((call) => call.method)
    expect(methods[0]).toBe("new_invoice")
    expect(methods[1]).toBe("get_invoice")
    expect(methods).toHaveLength(2)

    const updatedFresh = await getWorkerOrder(fresh.id)
    const updatedExisting = await getWorkerOrder(existing.id)
    expect(updatedFresh?.status).toBe("awaiting_payment")
    expect(updatedExisting?.status).toBe("awaiting_payment")
  })
})

describe("bounded concurrency and slow-RPC isolation", () => {
  test("slow RPC on one order does not block sibling orders and errors stay isolated", async () => {
    const node = new FiberNode()
    const provider = new RecordingProvider()
    const orderIds: string[] = []

    for (let i = 0; i < 6; i += 1) {
      const placed = await placeOrder(recipientPhone(i), QUOTED_AT)
      orderIds.push(placed.id)
    }

    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })

    const awaiting = await listByStatus("awaiting_payment")
    expect(awaiting).toHaveLength(6)
    const slowHash = awaiting[0]!.paymentHash!
    const failingHash = awaiting[1]!.paymentHash!

    let slowFinishedAt = 0
    const fastFinishedAt: number[] = []
    let maxInFlight = 0
    let inFlight = 0

    node.onRpc = async (method, param) => {
      if (method !== "get_invoice") return
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      try {
        if (param.payment_hash === slowHash) {
          await sleep(400)
          slowFinishedAt = performance.now()
          return
        }
        if (param.payment_hash === failingHash) {
          await sleep(20)
          throw new Error("simulated rpc failure")
        }
        await sleep(30)
        fastFinishedAt.push(performance.now())
      } finally {
        inFlight -= 1
      }
    }

    const result = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      concurrency: 5,
      now: QUOTED_AT,
    })

    expect(result.failures).toHaveLength(1)
    expect(result.failures[0]?.message).toContain("simulated rpc failure")
    expect(fastFinishedAt).toHaveLength(4)
    expect(slowFinishedAt).toBeGreaterThan(0)
    expect(maxInFlight).toBeGreaterThan(1)
    expect(maxInFlight).toBeLessThanOrEqual(5)
    // Every healthy sibling order must finish well before the slow 400ms RPC completes.
    for (const finished of fastFinishedAt) {
      expect(finished).toBeLessThan(slowFinishedAt - 100)
    }
  })

  test("scales uniform-latency 20-order batch proportionally with concurrency 5", async () => {
    const node = new FiberNode()
    const provider = new RecordingProvider()

    for (let i = 0; i < 20; i += 1) {
      await placeBuyerOrder(i, QUOTED_AT)
    }
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      concurrency: 5,
      now: QUOTED_AT,
    })

    node.onRpc = async (method) => {
      if (method === "get_invoice") await sleep(40)
    }

    const serialStart = performance.now()
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      concurrency: 1,
      now: QUOTED_AT,
    })
    const serialMs = performance.now() - serialStart

    const concurrentStart = performance.now()
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      concurrency: 5,
      now: QUOTED_AT,
    })
    const concurrentMs = performance.now() - concurrentStart

    expect(serialMs / concurrentMs).toBeGreaterThanOrEqual(3)
  })

  test("benchmark: prioritizes invoices ahead of polling and cuts pass latency >= 3x at concurrency 5", async () => {
    const rpcLatencyMs = 50
    const stalledLatencyMs = 1_000
    const awaitingCount = 20
    const creatingCount = 5

    async function seedScenario(): Promise<{
      node: FiberNode
      provider: RecordingProvider
      stalledHash: string
    }> {
      await database.reset()
      const node = new FiberNode()
      const provider = new RecordingProvider({
        name: "mock",
        async purchase(req) {
          return {
            status: "delivered",
            requestId: req.requestId,
            ref: `mock:${req.requestId}`,
          }
        },
        async requery(requestId) {
          return {
            status: "delivered",
            requestId,
            ref: `mock:${requestId}`,
          }
        },
      })

      const awaitingIds: string[] = []
      for (let i = 0; i < awaitingCount; i += 1) {
        const order = await placeBuyerOrder(i, QUOTED_AT)
        awaitingIds.push(order.id)
      }
      await runOnce({
        appSecret: APP_SECRET,
        fiber: node.client(),
        providers: { mock: provider },
        concurrency: 5,
        now: QUOTED_AT,
      })

      const awaitingOrders = await listByStatus("awaiting_payment")
      expect(awaitingOrders).toHaveLength(awaitingCount)
      const stalledHash = awaitingOrders[0]!.paymentHash!
      // Mark the other 19 awaiting_payment orders as paid (Received) so watchAwaitingPayment
      // exercises get_invoice -> provider.purchase -> settle_invoice -> get_invoice.
      for (let i = 1; i < awaitingOrders.length; i += 1) {
        node.setStatus(awaitingOrders[i]!.paymentHash!, "Received")
      }

      for (let i = 0; i < creatingCount; i += 1) {
        await placeBuyerOrder(100 + i, QUOTED_AT)
      }

      node.calls.length = 0
      return { node, provider, stalledHash }
    }

    // 1. Baseline: pre-fix serial order (expireUnpaidOrders -> watchAwaitingPayment -> createInvoices) at concurrency 1.
    const baseline = await seedScenario()
    let baselineFirstInvoiceMs = -1
    const baselineStart = performance.now()
    baseline.node.onRpc = async (method, param) => {
      const delay =
        method === "get_invoice" && param.payment_hash === baseline.stalledHash
          ? stalledLatencyMs
          : rpcLatencyMs
      await sleep(delay)
      if (method === "new_invoice" && baselineFirstInvoiceMs < 0) {
        baselineFirstInvoiceMs = performance.now() - baselineStart
      }
    }
    const baselineCtx: JobContext = {
      appSecret: APP_SECRET,
      fiber: baseline.node.client(),
      demoBuyerMaxShannons: 5_000_000_000n,
      providers: { mock: baseline.provider },
      currency: "Fibt",
      hashAlgorithm: "ckb_hash",
      holdWindowMs: DEFAULT_HOLD_DEADLINE_MS,
      concurrency: 1,
      seenOrderIds: new Set<string>(),
      now: QUOTED_AT,
      result: emptyResult(),
    }
    await expireUnpaidOrders(baselineCtx)
    await watchAwaitingPayment(baselineCtx)
    await createInvoices(baselineCtx)
    const baselinePassMs = performance.now() - baselineStart

    expect(baselineCtx.result.invoicesCreated).toBe(creatingCount)
    expect(baselineCtx.result.purchased).toBe(awaitingCount - 1)
    expect(baselineCtx.result.settled).toBe(awaitingCount - 1)
    expect(baseline.provider.purchases).toHaveLength(awaitingCount - 1)

    // 2. Post-fix: runOnce (createInvoices first, concurrency 5).
    const postFix = await seedScenario()
    let postFixFirstInvoiceMs = -1
    let postFixFirstPollMs = -1
    const postFixStart = performance.now()
    postFix.node.onRpc = async (method, param) => {
      const delay =
        method === "get_invoice" && param.payment_hash === postFix.stalledHash
          ? stalledLatencyMs
          : rpcLatencyMs
      await sleep(delay)
      const elapsed = performance.now() - postFixStart
      if (method === "new_invoice" && postFixFirstInvoiceMs < 0) {
        postFixFirstInvoiceMs = elapsed
      }
      if (method === "get_invoice" && postFixFirstPollMs < 0) {
        postFixFirstPollMs = elapsed
      }
    }
    const postFixResult = await runOnce({
      appSecret: APP_SECRET,
      fiber: postFix.node.client(),
      providers: { mock: postFix.provider },
      concurrency: 5,
      now: QUOTED_AT,
    })
    const postFixPassMs = performance.now() - postFixStart

    expect(postFixResult.invoicesCreated).toBe(creatingCount)
    expect(postFixResult.purchased).toBe(awaitingCount - 1)
    expect(postFixResult.settled).toBe(awaitingCount - 1)
    expect(postFixResult.failures).toEqual([])
    expect(postFix.provider.purchases).toHaveLength(awaitingCount - 1)

    const speedup = baselinePassMs / postFixPassMs
    console.info(
      `[worker-benchmark] baselinePassMs=${baselinePassMs.toFixed(1)} baselineFirstInvoiceMs=${baselineFirstInvoiceMs.toFixed(1)} postFixPassMs=${postFixPassMs.toFixed(1)} postFixFirstInvoiceMs=${postFixFirstInvoiceMs.toFixed(1)} speedup=${speedup.toFixed(2)}x`
    )

    // Time-to-first-invoice moves from behind the entire polling pass to the start of the pass.
    expect(postFixFirstInvoiceMs).toBeGreaterThan(0)
    expect(postFixFirstPollMs).toBeGreaterThan(postFixFirstInvoiceMs)
    expect(postFixFirstInvoiceMs).toBeLessThan(baselineFirstInvoiceMs / 10)
    // Total pass duration drops by at least 3x at concurrency 5.
    expect(speedup).toBeGreaterThanOrEqual(3)
  }, 20_000)
})
