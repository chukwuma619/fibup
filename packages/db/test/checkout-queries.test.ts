import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test"
import { randomBytes } from "node:crypto"

import { and, eq, isNull, or, sql } from "drizzle-orm"

import { getDb } from "../src/client.ts"
import { OrderConflict } from "../src/errors.ts"
import {
  MAX_OPEN_ANONYMOUS_HOLDS,
  MAX_OPEN_HOLDS_PER_PAYER,
  OPEN_HOLD_STATUSES,
} from "../src/limits.ts"
import {
  orderColumnName,
  publicOrderColumns,
  webOrderInsertColumns,
  webOrderUpdateColumns,
} from "../src/order-columns.ts"
import { orders, user } from "../src/schema/index.ts"
import { openTestDatabase, type TestDatabase } from "../src/testing.ts"
import {
  attachOrderToPayRequest,
  createOrder,
  createPayRequest,
  getPayRequestBySlug,
  readOrder,
} from "../src/web/index.ts"
import { insertPriceTick } from "../src/worker/index.ts"

const openHoldStatusSql = sql.raw(
  OPEN_HOLD_STATUSES.map((status) => `'${status}'`).join(", ")
)

type PlanNode = {
  "Node Type": string
  "Index Name"?: string
  "Rows Removed by Filter"?: number
  Filter?: string
  Plans?: PlanNode[]
}

function collectPlanNodes(node: PlanNode): PlanNode[] {
  const result: PlanNode[] = [node]
  for (const child of node.Plans ?? []) {
    result.push(...collectPlanNodes(child))
  }
  return result
}

function instrumentQueries(db: TestDatabase) {
  const client = db.client
  const originalQuery = client.query.bind(client)
  const originalTransaction = client.transaction.bind(client)
  const queries: string[] = []

  const wrapQuery = <T extends (...args: unknown[]) => Promise<unknown>>(
    fn: T
  ): T =>
    (async (queryText: string, ...rest: unknown[]): Promise<unknown> => {
      queries.push(queryText)
      return fn(queryText, ...rest)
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
    reset() {
      queries.length = 0
    },
    restore() {
      client.query = originalQuery
      client.transaction = originalTransaction
    },
  }
}

let db: TestDatabase

beforeAll(async () => {
  db = await openTestDatabase()
})

beforeEach(async () => {
  await db.reset()
})

afterAll(async () => {
  await db.close()
})

async function seedTick(now = new Date()) {
  return insertPriceTick({
    coingeckoUsd: 0.004,
    coingeckoNgn: 6.4,
    binanceCkbUsdt: 0.004,
    fetchedAt: now,
  })
}

async function seedUser(id: string) {
  const now = new Date()
  await getDb()
    .insert(user)
    .values({
      id,
      name: `User ${id}`,
      email: `${id}@example.com`,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    })
}

describe("checkout query consolidation", () => {
  test("createOrder skips price_ticks lookup when matching priceTick is supplied and returns full PublicOrder", async () => {
    const now = new Date()
    const tick = await seedTick(now)
    const trace = instrumentQueries(db)
    try {
      const { order, capabilityToken } = await createOrder({
        product: "airtime",
        network: "mtn",
        recipient: "08011111111",
        currency: "NGN",
        amount: 1000,
        fee: 0,
        amountNgn: 1000,
        priceTickId: tick.id,
        priceTick: tick,
        provider: "mock",
        quotedAt: now,
        now,
      })

      expect(trace.queries.length).toBe(4)
      expect(trace.queries.some((q) => /from "price_ticks"/i.test(q))).toBe(
        false
      )
      expect(trace.queries[0]).toMatch(/pg_advisory_xact_lock/i)
      expect(trace.queries[1]).toMatch(/filter\s*\(where/i)
      expect(trace.queries[2]).toMatch(/insert into "orders"/i)
      expect(trace.queries[2]).toMatch(/returning/i)
      expect(trace.queries[3]).toMatch(/pg_notify/i)

      const fetched = await readOrder(order.id, capabilityToken)
      expect(fetched).toEqual(order)
      expect(order.createdAt).toBeInstanceOf(Date)
      expect(order.updatedAt).toBeInstanceOf(Date)
      expect(typeof order.amountShannons).toBe("bigint")
      expect(typeof order.spread).toBe("number")
    } finally {
      trace.restore()
    }
  })

  test("createOrder falls back to querying price_ticks when priceTick is omitted or mismatched", async () => {
    const now = new Date()
    const tick = await seedTick(now)
    const trace = instrumentQueries(db)
    try {
      const { order } = await createOrder({
        product: "airtime",
        network: "mtn",
        recipient: "08011111112",
        currency: "NGN",
        amount: 1000,
        fee: 0,
        amountNgn: 1000,
        priceTickId: tick.id,
        provider: "mock",
        quotedAt: now,
        now,
      })
      expect(order.priceTickId).toBe(tick.id)
      expect(trace.queries.length).toBe(5)
      expect(trace.queries[0]).toMatch(/from "price_ticks"/i)
    } finally {
      trace.restore()
    }

    await expect(
      createOrder({
        product: "airtime",
        network: "mtn",
        recipient: "08011111113",
        currency: "NGN",
        amount: 1000,
        fee: 0,
        amountNgn: 1000,
        priceTickId: "00000000-0000-4000-8000-000000000001",
        provider: "mock",
        quotedAt: now,
        now,
      })
    ).rejects.toThrow("price tick does not exist")
  })

  test("assertOpenHoldCapacity preserves payer, anonymous, and recipient check order and messages", async () => {
    const now = new Date()
    const tick = await seedTick(now)
    await seedUser("payer-1")

    for (let i = 0; i < MAX_OPEN_HOLDS_PER_PAYER; i++) {
      await createOrder({
        product: "airtime",
        network: "mtn",
        recipient: `0802000000${i}`,
        currency: "NGN",
        amount: 500,
        fee: 0,
        amountNgn: 500,
        priceTickId: tick.id,
        priceTick: tick,
        provider: "mock",
        userId: "payer-1",
        quotedAt: now,
        now,
      })
    }

    // Both payer limit AND recipient limit are exceeded; payer error must win.
    await expect(
      createOrder({
        product: "airtime",
        network: "mtn",
        recipient: "08020000000",
        currency: "NGN",
        amount: 500,
        fee: 0,
        amountNgn: 500,
        priceTickId: tick.id,
        priceTick: tick,
        provider: "mock",
        userId: "payer-1",
        quotedAt: now,
        now,
      })
    ).rejects.toThrow(
      `You already have ${MAX_OPEN_HOLDS_PER_PAYER} open payments. Finish one before starting another.`
    )

    // A different payer can open a hold on the same recipient, but a duplicate
    // open hold by the same payer for that recipient must be rejected.
    await seedUser("payer-2")
    const payer2First = await createOrder({
      product: "airtime",
      network: "mtn",
      recipient: "08020000000",
      currency: "NGN",
      amount: 500,
      fee: 0,
      amountNgn: 500,
      priceTickId: tick.id,
      priceTick: tick,
      provider: "mock",
      userId: "payer-2",
      quotedAt: now,
      now,
    })
    expect(payer2First.order.userId).toBe("payer-2")

    await expect(
      createOrder({
        product: "airtime",
        network: "mtn",
        recipient: "08020000000",
        currency: "NGN",
        amount: 500,
        fee: 0,
        amountNgn: 500,
        priceTickId: tick.id,
        priceTick: tick,
        provider: "mock",
        userId: "payer-2",
        quotedAt: now,
        now,
      })
    ).rejects.toThrow(
      "This number or meter already has an open payment. Wait for it to finish before starting another."
    )

    // Anonymous limit check.
    for (let i = 0; i < MAX_OPEN_ANONYMOUS_HOLDS; i++) {
      await createOrder({
        product: "airtime",
        network: "mtn",
        recipient: `080300000${String(i).padStart(2, "0")}`,
        currency: "NGN",
        amount: 500,
        fee: 0,
        amountNgn: 500,
        priceTickId: tick.id,
        priceTick: tick,
        provider: "mock",
        quotedAt: now,
        now,
      })
    }

    await expect(
      createOrder({
        product: "airtime",
        network: "mtn",
        recipient: "08030000000",
        currency: "NGN",
        amount: 500,
        fee: 0,
        amountNgn: 500,
        priceTickId: tick.id,
        priceTick: tick,
        provider: "mock",
        quotedAt: now,
        now,
      })
    ).rejects.toThrow(
      "Too many open payments right now. Wait for one to finish and try again."
    )
  })

  test("getPayRequestBySlug skips latestOrder query when includeLatestOrder is false", async () => {
    const now = new Date()
    const tick = await seedTick(now)
    const req = await createPayRequest({
      requesterName: "Ada",
      product: "airtime",
      network: "mtn",
      recipient: "08044444444",
      currency: "NGN",
      amount: 1000,
      now,
    })
    const { order } = await createOrder({
      product: "airtime",
      network: "mtn",
      recipient: "08044444444",
      currency: "NGN",
      amount: 1000,
      fee: 0,
      amountNgn: 1000,
      priceTickId: tick.id,
      priceTick: tick,
      payRequestId: req.id,
      provider: "mock",
      quotedAt: now,
      now,
    })
    await attachOrderToPayRequest(req.id, order.id, now)

    const trace = instrumentQueries(db)
    try {
      const light = await getPayRequestBySlug(req.slug, {
        includeLatestOrder: false,
      })
      expect(light).not.toBeNull()
      expect(light?.request.id).toBe(req.id)
      expect(light?.latestOrder).toBeNull()
      expect(trace.queries.length).toBe(1)

      trace.reset()
      const full = await getPayRequestBySlug(req.slug)
      expect(full?.latestOrder?.id).toBe(order.id)
      expect(trace.queries.length).toBe(1)
      expect(trace.queries[0]).toMatch(/left join "orders"/i)
    } finally {
      trace.restore()
    }
  })

  test("EXPLAIN ANALYZE uses partial open-hold indexes with zero heap filter removals on 2,000 rows", async () => {
    const now = new Date()
    const tick = await seedTick(now)
    const quoteExpiresAt = new Date(now.getTime() + 5 * 60_000)

    await seedUser("user-target")

    const batchSize = 250
    const totalRows = 2000
    for (let offset = 0; offset < totalRows; offset += batchSize) {
      const values = []
      for (let i = offset; i < offset + batchSize; i++) {
        const isOpen = i < 500
        values.push({
          capabilityTokenHash: new Uint8Array(randomBytes(32)),
          userId: null,
          status: isOpen
            ? ("awaiting_payment" as const)
            : ("delivered" as const),
          asset: "CKB" as const,
          product: "airtime" as const,
          network: "mtn" as const,
          recipient: `0805${String(i).padStart(7, "0")}`,
          currency: "NGN" as const,
          amount: 1000,
          fee: 0,
          amountNgn: 1000,
          feeNgn: 0,
          spread: 0.02,
          fiatPerCkb: 6.4,
          amountShannons: 16_000_000_000n,
          priceTickId: tick.id,
          quotedAt: now,
          quoteExpiresAt,
          provider: "mock" as const,
          createdAt: now,
          updatedAt: now,
        })
      }
      await getDb().insert(orders).values(values)
    }

    await db.client.exec("ANALYZE orders")

    const payerCondition = eq(orders.userId, "user-target")
    const recipientCondition = eq(orders.recipient, "08050000042")
    const query = getDb()
      .select({
        payerCount: sql<number>`count(*) filter (where ${payerCondition})::int`,
        recipientCount: sql<number>`count(*) filter (where ${recipientCondition})::int`,
      })
      .from(orders)
      .where(
        and(
          sql`${orders.status} in (${openHoldStatusSql})`,
          or(payerCondition, recipientCondition)
        )
      )
      .toSQL()

    const explainResult = await db.client.query<{
      "QUERY PLAN": Array<{ Plan: PlanNode }>
    }>(`EXPLAIN (ANALYZE, FORMAT JSON) ${query.sql}`, query.params)

    const rootPlan = explainResult.rows[0]?.["QUERY PLAN"]?.[0]?.Plan
    expect(rootPlan).toBeDefined()
    const nodes = collectPlanNodes(rootPlan!)

    const indexNames = nodes
      .map((node) => node["Index Name"])
      .filter((name): name is string => Boolean(name))

    expect(indexNames).toContain("orders_open_hold_recipient_idx")
    expect(indexNames).toContain("orders_open_hold_user_id_idx")
    expect(nodes.some((node) => node["Node Type"] === "Seq Scan")).toBe(false)

    const recipientFilterRemovals = nodes
      .filter((node) => node.Filter?.includes("recipient"))
      .reduce((sum, node) => sum + (node["Rows Removed by Filter"] ?? 0), 0)
    expect(recipientFilterRemovals).toBe(0)

    // Also verify the anonymous branch uses partial index on recipient.
    const anonPayerCondition = isNull(orders.userId)
    const anonQuery = getDb()
      .select({
        payerCount: sql<number>`count(*) filter (where ${anonPayerCondition})::int`,
        recipientCount: sql<number>`count(*) filter (where ${recipientCondition})::int`,
      })
      .from(orders)
      .where(
        and(
          sql`${orders.status} in (${openHoldStatusSql})`,
          or(anonPayerCondition, recipientCondition)
        )
      )
      .toSQL()

    const anonExplain = await db.client.query<{
      "QUERY PLAN": Array<{ Plan: PlanNode }>
    }>(`EXPLAIN (ANALYZE, FORMAT JSON) ${anonQuery.sql}`, anonQuery.params)
    const anonNodes = collectPlanNodes(
      anonExplain.rows[0]!["QUERY PLAN"][0]!.Plan
    )
    expect(anonNodes.some((node) => node["Node Type"] === "Seq Scan")).toBe(
      false
    )
    expect(
      anonNodes.some(
        (node) => node["Index Name"] === "orders_open_hold_recipient_idx"
      )
    ).toBe(true)
  })

  test("createOrder succeeds under fibup_web least-privilege role without touching denied columns", async () => {
    const now = new Date()
    const tick = await seedTick(now)

    const readable = Object.values(publicOrderColumns)
      .map((column) => orderColumnName(column))
      .join(", ")
    const insertable = webOrderInsertColumns
      .map((column) => orderColumnName(column))
      .join(", ")
    const updatable = webOrderUpdateColumns
      .map((column) => orderColumnName(column))
      .join(", ")

    await db.client.exec(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fibup_web') THEN
          CREATE ROLE fibup_web NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
        END IF;
      END $$;
      GRANT USAGE ON SCHEMA public TO fibup_web;
      GRANT SELECT ON TABLE price_ticks, node_liquidity TO fibup_web;
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE pay_requests, saved_recipients TO fibup_web;
      REVOKE ALL ON TABLE orders FROM fibup_web;
      GRANT SELECT (${readable}) ON orders TO fibup_web;
      GRANT INSERT (${insertable}) ON orders TO fibup_web;
      GRANT UPDATE (${updatable}) ON orders TO fibup_web;
    `)

    await db.client.exec("SET ROLE fibup_web")
    try {
      const { order, capabilityToken } = await createOrder({
        product: "airtime",
        network: "mtn",
        recipient: "08099999999",
        currency: "NGN",
        amount: 1000,
        fee: 0,
        amountNgn: 1000,
        priceTickId: tick.id,
        priceTick: tick,
        provider: "mock",
        quotedAt: now,
        now,
      })
      expect(order.status).toBe("creating_invoice")
      expect(order.recipient).toBe("08099999999")
      expect(capabilityToken.length).toBeGreaterThan(10)

      // Confirm secret column remains denied under fibup_web.
      let denied = false
      try {
        await db.client.query("SELECT preimage_ciphertext FROM orders LIMIT 1")
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "42501"
        ) {
          denied = true
        } else {
          throw error
        }
      }
      expect(denied).toBe(true)

      // Confirm OrderConflict still works cleanly under fibup_web.
      await expect(
        createOrder({
          product: "airtime",
          network: "mtn",
          recipient: "08099999999",
          currency: "NGN",
          amount: 1000,
          fee: 0,
          amountNgn: 1000,
          priceTickId: tick.id,
          priceTick: tick,
          provider: "mock",
          quotedAt: now,
          now,
        })
      ).rejects.toBeInstanceOf(OrderConflict)
    } finally {
      await db.client.exec("RESET ROLE")
    }
  })
})
