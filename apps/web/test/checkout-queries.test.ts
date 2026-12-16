import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  mock,
  test,
} from "bun:test"

import { openTestDatabase, type TestDatabase } from "@workspace/db/testing"
import {
  attachOrderToPayRequest,
  createOrder,
  createPayRequest,
} from "@workspace/db/web"
import { insertPriceTick, upsertNodeLiquidity } from "@workspace/db/worker"

let sessionResult: { user: { id: string } } | null = null

let placeTopupOrder: typeof import("@/lib/orders-api").placeTopupOrder
let previewQuote: typeof import("@/lib/orders-api").previewQuote
let postPayRequestOrder: typeof import("@/app/api/pay-requests/[slug]/order/route").POST

function instrumentQueries(db: TestDatabase) {
  const client = db.client
  const originalQuery = client.query.bind(client)
  const originalTransaction = client.transaction.bind(client)
  const queries: string[] = []
  let inFlight = 0
  let peakConcurrency = 0

  const wrapQuery = <T extends (...args: unknown[]) => Promise<unknown>>(
    fn: T
  ): T =>
    (async (queryText: string, ...rest: unknown[]): Promise<unknown> => {
      queries.push(queryText)
      inFlight += 1
      if (inFlight > peakConcurrency) {
        peakConcurrency = inFlight
      }
      try {
        return await fn(queryText, ...rest)
      } finally {
        inFlight -= 1
      }
    }) as T

  client.query = wrapQuery(
    originalQuery as (...args: unknown[]) => Promise<unknown>
  ) as typeof client.query

  client.transaction = (async <T>(
    callback: (
      tx: Parameters<Parameters<typeof originalTransaction>[0]>[0]
    ) => Promise<T>
  ): Promise<T> =>
    originalTransaction(async (tx) => {
      const origTxQuery = tx.query.bind(tx)
      tx.query = wrapQuery(
        origTxQuery as (...args: unknown[]) => Promise<unknown>
      ) as typeof tx.query
      return callback(tx)
    })) as typeof client.transaction

  return {
    queries,
    get peakConcurrency() {
      return peakConcurrency
    },
    reset() {
      queries.length = 0
      inFlight = 0
      peakConcurrency = 0
    },
    restore() {
      client.query = originalQuery
      client.transaction = originalTransaction
    },
  }
}

let db: TestDatabase

beforeAll(async () => {
  mock.module("next/headers", () => ({
    headers: async () => new Headers(),
    cookies: async () => ({
      get: () => undefined,
    }),
  }))
  mock.module("@/lib/auth", () => ({
    getAuth: () => ({
      api: {
        getSession: async () => sessionResult,
      },
    }),
  }))
  ;({ placeTopupOrder, previewQuote } = await import("@/lib/orders-api"))
  ;({ POST: postPayRequestOrder } =
    await import("@/app/api/pay-requests/[slug]/order/route"))
  db = await openTestDatabase()
})

beforeEach(async () => {
  await db.reset()
  sessionResult = null
})

afterAll(async () => {
  await db.close()
})

async function seedMarket(now = new Date()) {
  const tick = await insertPriceTick({
    coingeckoUsd: 0.004,
    coingeckoNgn: 6.4,
    binanceCkbUsdt: 0.004,
    fetchedAt: now,
  })
  await upsertNodeLiquidity({
    asset: "CKB",
    maxInboundShannons: 500_000_000_000n,
    totalInboundShannons: 500_000_000_000n,
    totalOutboundShannons: 100_000_000_000n,
    readyChannels: 2,
    checkedAt: now,
  })
  return tick
}

describe("web checkout query ceilings", () => {
  test("previewQuote runs freshPriceTick and getNodeLiquidity concurrently without leaking rawTick", async () => {
    await seedMarket()
    const trace = instrumentQueries(db)
    try {
      const preview = await previewQuote({
        product: "airtime",
        network: "mtn",
        recipient: "08011111111",
        amount: 1000,
        currency: "NGN",
      })
      expect(trace.queries.length).toBe(2)
      expect(trace.peakConcurrency).toBe(2)
      expect("rawTick" in preview).toBe(false)
      expect(preview.hasCapacity).toBe(true)
    } finally {
      trace.restore()
    }
  })

  test("placeTopupOrder executes at most 6 SQL queries across 5 round trips", async () => {
    await seedMarket()
    const trace = instrumentQueries(db)
    try {
      const placed = await placeTopupOrder({
        product: "airtime",
        network: "mtn",
        recipient: "08011111112",
        amount: 1000,
        currency: "NGN",
      })
      expect(placed.order.recipient).toBe("08011111112")
      expect(placed.capabilityToken.length).toBeGreaterThan(10)
      expect(trace.queries.length).toBeLessThanOrEqual(6)
      expect(trace.queries.length).toBe(6)
      expect(trace.peakConcurrency).toBe(2)
    } finally {
      trace.restore()
    }
  })

  test("POST /api/pay-requests/[slug]/order executes at most 10 SQL queries via LEFT JOIN and rejects active holds", async () => {
    const now = new Date()
    const tick = await seedMarket(now)

    const payRequest = await createPayRequest({
      requesterName: "Chidi",
      product: "airtime",
      network: "mtn",
      recipient: "08011111113",
      currency: "NGN",
      amount: 1000,
      now,
    })

    // Seed a prior terminal order attached as latestOrderId to ensure the
    // checkout route loads it in the same LEFT JOIN without a second query.
    const prior = await createOrder({
      product: "airtime",
      network: "mtn",
      recipient: "08011111114",
      currency: "NGN",
      amount: 1000,
      fee: 0,
      amountNgn: 1000,
      priceTickId: tick.id,
      priceTick: tick,
      payRequestId: payRequest.id,
      provider: "mock",
      quotedAt: now,
      now,
    })
    await db.client.query(
      `UPDATE orders SET status = 'expired' WHERE id = $1`,
      [prior.order.id]
    )
    await attachOrderToPayRequest(payRequest.id, prior.order.id, now)

    const trace = instrumentQueries(db)
    try {
      const response = await postPayRequestOrder(
        new Request(
          `http://localhost:3000/api/pay-requests/${payRequest.slug}/order`,
          { method: "POST" }
        ),
        { params: Promise.resolve({ slug: payRequest.slug }) }
      )
      expect(response.status).toBe(201)
      const body = (await response.json()) as {
        order: { id: string; payRequestId: string | null }
        capabilityToken: string
        orderUrl: string
      }
      expect(body.order.payRequestId).toBe(payRequest.id)
      expect(body.capabilityToken.length).toBeGreaterThan(10)
      expect(body.orderUrl).toContain(`/orders/${body.order.id}?token=`)

      // 1 LEFT JOIN pay_requests lookup + 2 parallel quote/liquidity reads +
      // 6 tx queries (FOR UPDATE pay_requests, latestOrder status check,
      // advisory lock, COUNT(*) FILTER capacity check, INSERT...RETURNING,
      // UPDATE pay_requests) + 1 pg_notify = 10 SQL queries.
      expect(trace.queries.length).toBeLessThanOrEqual(10)
      expect(trace.queries.length).toBe(10)
      expect(trace.peakConcurrency).toBe(2)
      expect(trace.queries[0]).toMatch(/left join "orders"/i)

      // A second request while the newly attached order is still active must return 409.
      const duplicate = await postPayRequestOrder(
        new Request(
          `http://localhost:3000/api/pay-requests/${payRequest.slug}/order`,
          { method: "POST" }
        ),
        { params: Promise.resolve({ slug: payRequest.slug }) }
      )
      expect(duplicate.status).toBe(409)
    } finally {
      trace.restore()
    }
  })
})
