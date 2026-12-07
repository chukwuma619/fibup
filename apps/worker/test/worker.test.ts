import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test"
import type { TestDatabase } from "@workspace/db/testing"
import {
  CLAIM_STALE_MS,
  decryptOrderPreimage,
  freshPriceTick,
  getWorkerOrder,
} from "@workspace/db/worker"
import { toFiberHex } from "@workspace/fiber"
import { QUOTE_TTL_MS } from "@workspace/pricing"
import { BINANCE_CKBUSDT_URL, COINGECKO_PRICE_URL } from "@workspace/pricing"
import { SANDBOX_PENDING_PHONE } from "@workspace/providers"

import { refreshPrice } from "../src/jobs/prices.ts"
import { holdDeadline, USABLE_HOLD_MS } from "../src/lib/hold-window.ts"
import { runOnce } from "../src/runner.ts"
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

describe("hold deadline", () => {
  test("leaves 79 minutes after the release-build safety window", () => {
    expect(USABLE_HOLD_MS).toBe(79 * 60 * 1000)
    expect(holdDeadline(QUOTED_AT).getTime() - QUOTED_AT.getTime()).toBe(
      USABLE_HOLD_MS
    )
  })
})

describe("price poll", () => {
  test("stores a tick and skips another poll inside 60 seconds", async () => {
    let calls = 0
    const fetchImpl = async (url: string) => {
      calls += 1
      if (url === COINGECKO_PRICE_URL) {
        return json({ "nervos-network": { usd: 20, ngn: 2000 } })
      }
      if (url === BINANCE_CKBUSDT_URL) {
        return json({ symbol: "CKBUSDT", price: "21" })
      }
      return json({}, 404)
    }

    expect(
      await refreshPrice({ apiKey: "demo-key", now: QUOTED_AT, fetchImpl })
    ).toBe("stored")
    expect(
      await refreshPrice({
        apiKey: "demo-key",
        now: new Date(QUOTED_AT.getTime() + 59_000),
        fetchImpl,
      })
    ).toBe("cached")
    expect(calls).toBe(2)
    expect(await freshPriceTick(QUOTED_AT)).not.toBeNull()
  })

  test("keeps quoting on a failed poll and stops after 5 minutes", async () => {
    const ok = async (url: string) => {
      if (url === COINGECKO_PRICE_URL) {
        return json({ "nervos-network": { usd: 20, ngn: 2000 } })
      }
      return json({ symbol: "CKBUSDT", price: "21" })
    }
    await refreshPrice({ apiKey: "demo-key", now: QUOTED_AT, fetchImpl: ok })

    const failing = async () => json({}, 503)
    expect(
      await refreshPrice({
        apiKey: "demo-key",
        now: new Date(QUOTED_AT.getTime() + 61_000),
        fetchImpl: failing,
      })
    ).toBe("cached")
    expect(
      await refreshPrice({
        apiKey: "demo-key",
        now: new Date(QUOTED_AT.getTime() + 5 * 60 * 1000 + 1),
        fetchImpl: failing,
      })
    ).toBe("stale")
  })
})

describe("order machine", () => {
  test("creates a hold invoice and keeps the preimage off the node", async () => {
    const placed = await placeOrder()
    const node = new FiberNode()
    const provider = new RecordingProvider()

    const result = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })

    const order = await getWorkerOrder(placed.id)
    const created = node.calls.find((call) => call.method === "new_invoice")
    expect(result.invoicesCreated).toBe(1)
    expect(result.failures).toEqual([])
    expect(order?.status).toBe("awaiting_payment")
    expect(order?.fiberStatus).toBe("Open")
    expect(order?.revealedPreimage).toBeNull()
    expect(created?.param).toMatchObject({
      payment_hash: order?.paymentHash,
      amount: toFiberHex(placed.amountShannons),
      currency: "Fibt",
      hash_algorithm: "ckb_hash",
    })
    expect(created?.param).not.toHaveProperty("payment_preimage")
    expect(provider.purchases).toEqual([])
    const preimage = decryptOrderPreimage(order!, APP_SECRET)
    expect(preimage).toHaveLength(32)
  })

  test("reuses the stored preimage when invoice creation is retried", async () => {
    const placed = await placeOrder()
    const node = new FiberNode()
    node.failNextNewInvoice = true
    const providers = { mock: new RecordingProvider() }

    const failed = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers,
      now: QUOTED_AT,
    })
    const stored = await getWorkerOrder(placed.id)
    const retried = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers,
      now: new Date(QUOTED_AT.getTime() + CLAIM_STALE_MS + 1),
    })
    const order = await getWorkerOrder(placed.id)

    expect(failed.invoicesCreated).toBe(0)
    expect(failed.failures).toHaveLength(1)
    expect(retried.invoicesCreated).toBe(1)
    expect(order?.paymentHash).toBe(stored?.paymentHash)
    expect(order?.invoiceAddress).toMatch(/^fibt1/)
    expect(
      node.calls.filter((call) => call.method === "new_invoice")
    ).toHaveLength(2)
  })

  test("settles only after the provider delivers and the invoice is Paid", async () => {
    const placed = await placeOrder()
    const node = new FiberNode()
    const provider = new RecordingProvider()
    const input = {
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    }
    await runOnce(input)
    const open = await getWorkerOrder(placed.id)
    node.setStatus(open!.paymentHash!, "Received")
    node.holdSettle = true

    const held = await runOnce(input)
    const settling = await getWorkerOrder(placed.id)
    node.holdSettle = false
    const paid = await runOnce(input)
    const delivered = await getWorkerOrder(placed.id)

    expect(held.purchased).toBe(1)
    expect(held.settled).toBe(0)
    expect(provider.purchases).toEqual([
      expect.objectContaining({ amountNgn: 100, recipient: "08011111111" }),
    ])
    expect(settling?.status).toBe("settling")
    expect(settling?.revealedPreimage).toBeNull()
    expect(paid.settled).toBe(1)
    expect(delivered?.status).toBe("delivered")
    expect(delivered?.fiberStatus).toBe("Paid")
    const settledPreimage = node.calls.find(
      (call) => call.method === "settle_invoice"
    )?.param.payment_preimage
    expect(delivered?.revealedPreimage).toBe(
      typeof settledPreimage === "string" ? settledPreimage : undefined
    )
    expect(decryptOrderPreimage(delivered!, APP_SECRET)).toBeNull()
  })

  test("refunds a failed top-up without settling", async () => {
    const placed = await placeOrder("08022222222")
    const node = new FiberNode()
    const provider = new RecordingProvider()
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })
    const open = await getWorkerOrder(placed.id)
    node.setStatus(open!.paymentHash!, "Received")

    const result = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })
    const order = await getWorkerOrder(placed.id)

    expect(result.refunded).toBe(1)
    expect(result.settled).toBe(0)
    expect(order?.status).toBe("refunded")
    expect(order?.providerStatus).toBe("failed")
    expect(order?.fiberStatus).toBe("Cancelled")
    expect(node.calls.some((call) => call.method === "settle_invoice")).toBe(
      false
    )
  })

  test("cancels an unpaid invoice after the quote lock and does not purchase", async () => {
    const placed = await placeOrder()
    const node = new FiberNode()
    const provider = new RecordingProvider()
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })

    const result = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: new Date(QUOTED_AT.getTime() + QUOTE_TTL_MS),
    })
    const order = await getWorkerOrder(placed.id)

    expect(result.expired).toBe(1)
    expect(order?.status).toBe("expired")
    expect(order?.fiberStatus).toBe("Cancelled")
    expect(provider.purchases).toEqual([])
    expect(node.calls.some((call) => call.method === "cancel_invoice")).toBe(
      true
    )
  })

  test("refunds a payment that arrives after the quote lock", async () => {
    const placed = await placeOrder()
    const node = new FiberNode()
    const provider = new RecordingProvider()
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })
    const open = await getWorkerOrder(placed.id)
    node.setStatus(open!.paymentHash!, "Received")

    const result = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: new Date(QUOTED_AT.getTime() + QUOTE_TTL_MS),
    })
    const order = await getWorkerOrder(placed.id)

    expect(result.refunded).toBe(1)
    expect(order?.status).toBe("refunded")
    expect(provider.purchases).toEqual([])
    expect(decryptOrderPreimage(order!, APP_SECRET)).toBeNull()
  })

  test("keeps a pending top-up until the hold deadline, then refunds", async () => {
    const placed = await placeOrder(SANDBOX_PENDING_PHONE)
    const node = new FiberNode()
    const provider = new RecordingProvider()
    const providers = { mock: provider }
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers,
      now: QUOTED_AT,
    })
    const open = await getWorkerOrder(placed.id)
    node.setStatus(open!.paymentHash!, "Received")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers,
      now: QUOTED_AT,
    })
    const pending = await getWorkerOrder(placed.id)
    const deadline = pending?.holdDeadlineAt
    if (deadline === null || deadline === undefined) {
      throw new Error("hold deadline was not stored")
    }

    const refunded = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers,
      now: deadline,
    })
    const order = await getWorkerOrder(placed.id)

    expect(pending?.status).toBe("purchasing")
    expect(pending?.providerStatus).toBe("pending")
    expect(node.calls.some((call) => call.method === "settle_invoice")).toBe(
      false
    )
    expect(refunded.refunded).toBe(1)
    expect(order?.status).toBe("refunded")
  })

  test("settles a delivered top-up that reaches the hold deadline", async () => {
    const placed = await placeOrder()
    const node = new FiberNode()
    const provider = new RecordingProvider()
    const providers = { mock: provider }
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers,
      now: QUOTED_AT,
    })
    const open = await getWorkerOrder(placed.id)
    node.setStatus(open!.paymentHash!, "Received")
    node.holdSettle = true
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers,
      now: QUOTED_AT,
    })
    const settling = await getWorkerOrder(placed.id)
    node.holdSettle = false

    const result = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers,
      now: settling!.holdDeadlineAt!,
    })
    const order = await getWorkerOrder(placed.id)

    expect(settling?.status).toBe("settling")
    expect(result.settled).toBe(1)
    expect(result.refunded).toBe(0)
    expect(order?.status).toBe("delivered")
    expect(order?.fiberStatus).toBe("Paid")
  })
})

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}
