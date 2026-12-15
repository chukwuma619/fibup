import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test"

import { user } from "../src/schema/index.ts"
import { openTestDatabase, type TestDatabase } from "../src/testing.ts"
import {
  countOrdersForUser,
  createOrder,
  getDb,
  listOrdersForUser,
} from "../src/web/index.ts"
import { insertPriceTick } from "../src/worker/index.ts"

const QUOTED_AT = new Date("2026-12-07T12:00:00.000Z")

let database: TestDatabase

beforeAll(async () => {
  database = await openTestDatabase()
})

afterAll(async () => {
  await database.close()
})

beforeEach(async () => {
  await database.reset()
})

async function createTestUser(id: string): Promise<void> {
  await getDb()
    .insert(user)
    .values({
      id,
      name: `User ${id}`,
      email: `${id}@example.test`,
      emailVerified: false,
      isAnonymous: true,
    })
}

async function createTestOrder(userId: string, recipient: string) {
  const tick = await insertPriceTick({
    coingeckoUsd: 20,
    coingeckoNgn: 2000,
    binanceCkbUsdt: 21,
    fetchedAt: new Date(QUOTED_AT.getTime() - 1_000),
  })
  return createOrder({
    product: "airtime",
    network: "mtn",
    recipient,
    currency: "NGN",
    amount: 100,
    fee: 10,
    amountNgn: 100,
    priceTickId: tick.id,
    provider: "mock",
    userId,
    quotedAt: QUOTED_AT,
    now: QUOTED_AT,
  })
}

describe("countOrdersForUser", () => {
  test("returns 0 immediately for blank or whitespace-only userId without querying", async () => {
    const queries: string[] = []
    const originalQuery = database.client.query.bind(database.client)
    database.client.query = ((sqlText: string, ...rest: unknown[]) => {
      queries.push(sqlText)
      return (originalQuery as (...args: unknown[]) => unknown)(
        sqlText,
        ...rest
      )
    }) as typeof database.client.query

    try {
      expect(await countOrdersForUser("")).toBe(0)
      expect(await countOrdersForUser("   ")).toBe(0)
      expect(queries).toHaveLength(0)
    } finally {
      database.client.query = originalQuery
    }
  })

  test("returns 0 for an unknown user", async () => {
    expect(await countOrdersForUser("user-does-not-exist")).toBe(0)
  })

  test("returns exact order count per user using SELECT count(*) without 44-column reads or sorting", async () => {
    await createTestUser("user-a")
    await createTestUser("user-b")

    await createTestOrder("user-a", "08011111111")
    await createTestOrder("user-a", "08022222222")
    await createTestOrder("user-a", "08033333333")
    await createTestOrder("user-b", "08044444444")

    const queries: string[] = []
    const originalQuery = database.client.query.bind(database.client)
    database.client.query = ((sqlText: string, ...rest: unknown[]) => {
      queries.push(sqlText)
      return (originalQuery as (...args: unknown[]) => unknown)(
        sqlText,
        ...rest
      )
    }) as typeof database.client.query

    try {
      expect(await countOrdersForUser("user-a")).toBe(3)
      expect(await countOrdersForUser("user-b")).toBe(1)
    } finally {
      database.client.query = originalQuery
    }

    expect(queries).toHaveLength(2)
    for (const sqlText of queries) {
      const normalized = sqlText.toLowerCase()
      expect(normalized).toContain("select count(*)")
      expect(normalized).toContain('from "orders"')
      expect(normalized).toContain('"orders"."user_id" = $1')
      expect(normalized).not.toContain("order by")
      expect(normalized).not.toContain("invoice_address")
    }

    // Verify listOrdersForUser still returns full order rows unchanged.
    const listed = await listOrdersForUser("user-a")
    expect(listed).toHaveLength(3)
  })
})
