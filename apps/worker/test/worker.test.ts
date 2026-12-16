import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test"

import { orders, user } from "@workspace/db/schema"
import type { TestDatabase } from "@workspace/db/testing"
import { getDb } from "@workspace/db/web"
import {
  OrderConflict,
  beginPurchase,
  decryptOrderPreimage,
  decryptPreimage,
  getWorkerOrder,
  insertPriceTick,
  recordFiberStatus,
  storePreimage,
} from "@workspace/db/worker"
import { paymentHash, randomPreimage, toFiberHex } from "@workspace/fiber"
import { QUOTE_TTL_MS } from "@workspace/pricing"
import {
  MockProvider,
  ProviderError,
  SANDBOX_PENDING_PHONE,
  SANDBOX_TIMEOUT_PHONE,
  newRequestId,
  type Provider,
  type TopupRequest,
  type TopupResult,
} from "@workspace/providers"

import { readWorkerConfig } from "../src/config.ts"
import { refreshPrice } from "../src/jobs/prices.ts"
import {
  createRefreshScheduleState,
  REQUERY_BASE_MS,
} from "../src/lib/backoff.ts"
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

describe("worker money-safety", () => {
  test("creates hold invoice off-node and binds preimage encryption with per-order AAD and 16-byte GCM tag", async () => {
    const placed = await placeOrder()
    const node = new FiberNode()
    const provider = new RecordingProvider()

    const result = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })

    const other = await placeOrder("08022222222")

    const order = await getWorkerOrder(placed.id)
    const created = node.calls.find((call) => call.method === "new_invoice")
    expect(result.invoicesCreated).toBe(1)
    expect(order?.status).toBe("awaiting_payment")
    expect(created?.param).not.toHaveProperty("payment_preimage")
    expect(provider.purchases).toEqual([])

    const preimage = decryptOrderPreimage(order!, APP_SECRET)
    expect(preimage).toHaveLength(32)

    const wrongKey = new Uint8Array(32).fill(1)
    expect(() => decryptOrderPreimage(order!, wrongKey)).toThrow(
      "failed authentication"
    )
    expect(() =>
      decryptOrderPreimage({ ...order!, id: other.id }, APP_SECRET)
    ).toThrow("failed authentication")
    expect(() =>
      decryptPreimage(
        {
          ciphertext: order!.preimageCiphertext!,
          nonce: order!.preimageNonce!,
          tag: order!.preimageTag!.slice(0, 12),
        },
        APP_SECRET,
        new TextEncoder().encode(order!.id)
      )
    ).toThrow("16 bytes")
  })

  test("settles only after provider delivers and Fiber is Paid, upgrading fallback ref and dropping ciphertext", async () => {
    const placed = await placeOrder("08011111111", QUOTED_AT, "mock")
    const node = new FiberNode()
    let calls = 0
    const provider: Provider = {
      name: "mock",
      async purchase(req: TopupRequest): Promise<TopupResult> {
        calls += 1
        return {
          status: "pending",
          requestId: req.requestId,
          ref: req.requestId,
        }
      },
      async requery(requestId: string): Promise<TopupResult> {
        calls += 1
        return { status: "delivered", requestId, ref: "mock-tx-99" }
      },
    }

    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })
    const open = await getWorkerOrder(placed.id)
    node.setStatus(open!.paymentHash!, "Received")

    const held = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })
    expect(held.purchased).toBe(1)
    expect(calls).toBe(1)

    node.holdSettle = true
    const requeryTime = new Date(QUOTED_AT.getTime() + REQUERY_BASE_MS)
    const settlingRun = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: requeryTime,
    })
    const settling = await getWorkerOrder(placed.id)
    expect(settlingRun.settled).toBe(0)
    expect(settling?.status).toBe("settling")
    expect(settling?.providerRef).toBe("mock-tx-99")
    expect(settling?.revealedPreimage).toBeNull()

    node.holdSettle = false
    const settledRun = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: requeryTime,
    })
    const delivered = await getWorkerOrder(placed.id)
    expect(settledRun.settled).toBe(1)
    expect(delivered?.status).toBe("delivered")
    expect(delivered?.fiberStatus).toBe("Paid")
    expect(delivered?.revealedPreimage).toBeTruthy()
    expect(decryptOrderPreimage(delivered!, APP_SECRET)).toBeNull()
  })

  test("refunds failed top-ups and invalid provider errors without settling", async () => {
    const failedOrder = await placeOrder("08022222222")
    const node = new FiberNode()
    const mock = new RecordingProvider()
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock },
      now: QUOTED_AT,
    })
    const openFail = await getWorkerOrder(failedOrder.id)
    node.setStatus(openFail!.paymentHash!, "Received")

    const refunded = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock },
      now: QUOTED_AT,
    })
    expect(refunded.refunded).toBe(1)
    expect(refunded.settled).toBe(0)
    expect((await getWorkerOrder(failedOrder.id))?.status).toBe("refunded")
    expect(node.calls.some((call) => call.method === "settle_invoice")).toBe(
      false
    )

    const rejected = await placeOrder("08011111111", QUOTED_AT, "mock")
    const rejecting: Provider = {
      name: "mock",
      async purchase() {
        throw new ProviderError("provider rejected the request", "invalid")
      },
      async requery(requestId) {
        return { status: "failed", requestId, ref: "rejected" }
      },
    }
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: rejecting },
      now: QUOTED_AT,
    })
    const openRejected = await getWorkerOrder(rejected.id)
    node.setStatus(openRejected!.paymentHash!, "Received")
    const rejectedRun = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: rejecting },
      now: QUOTED_AT,
    })
    expect(rejectedRun.refunded).toBe(1)
    expect(rejectedRun.settled).toBe(0)
    expect((await getWorkerOrder(rejected.id))?.status).toBe("refunded")
    expect((await getWorkerOrder(rejected.id))?.provider).toBe("mock")
    expect(node.calls.some((call) => call.method === "settle_invoice")).toBe(
      false
    )
  })

  test("cancels expired unpaid/orphaned invoices and refunds late payments", async () => {
    const orphaned = await placeOrder()
    const preimage = randomPreimage()
    const hash = paymentHash(preimage, "ckb_hash")
    await storePreimage(orphaned.id, {
      preimage,
      paymentHash: hash,
      appSecret: APP_SECRET,
      now: QUOTED_AT,
    })
    const node = new FiberNode()
    node.createRawInvoice({
      paymentHash: hash,
      amount: toFiberHex(orphaned.amountShannons),
    })

    const late = await placeOrder("08033333333")
    const provider = new RecordingProvider()
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })
    const openLate = await getWorkerOrder(late.id)
    node.setStatus(openLate!.paymentHash!, "Received")

    const expiryRun = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: new Date(QUOTED_AT.getTime() + QUOTE_TTL_MS),
    })
    expect(expiryRun.expired).toBe(1)
    expect(expiryRun.refunded).toBe(1)
    expect((await getWorkerOrder(orphaned.id))?.status).toBe("expired")
    expect((await getWorkerOrder(late.id))?.status).toBe("refunded")
    expect(provider.purchases).toEqual([])
  })

  test("recovers provider timeout across Africa/Lagos midnight via requery", async () => {
    const beforeMidnight = new Date("2026-12-07T22:59:30.000Z")
    const afterMidnight = new Date("2026-12-07T23:00:30.000Z")
    const placed = await placeOrder(SANDBOX_TIMEOUT_PHONE, beforeMidnight)
    const node = new FiberNode()
    const initialMock = new RecordingProvider()
    let requeries = 0
    const recoveringMock: Provider = {
      name: "mock",
      async purchase(): Promise<TopupResult> {
        throw new Error("should not re-POST purchase after timeout/midnight")
      },
      async requery(requestId: string): Promise<TopupResult> {
        requeries += 1
        return {
          status: "delivered",
          requestId,
          ref: "recovered-after-midnight",
        }
      },
    }

    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: initialMock },
      now: beforeMidnight,
    })
    const open = await getWorkerOrder(placed.id)
    node.setStatus(open!.paymentHash!, "Received")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: initialMock },
      now: beforeMidnight,
    })
    expect((await getWorkerOrder(placed.id))?.providerStatus).toBe("pending")

    const recovered = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: recoveringMock },
      now: afterMidnight,
    })
    expect(requeries).toBe(1)
    expect(recovered.settled).toBe(1)
    expect((await getWorkerOrder(placed.id))?.status).toBe("delivered")
  })

  test("captures an unresolved vend at the hold deadline and settles once the provider confirms", async () => {
    const pendingOrder = await placeOrder(SANDBOX_PENDING_PHONE)
    const node = new FiberNode()
    const mock = new RecordingProvider()
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock },
      now: QUOTED_AT,
    })
    const openPending = await getWorkerOrder(pendingOrder.id)
    node.setStatus(openPending!.paymentHash!, "Received")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock },
      now: QUOTED_AT,
    })
    const pending = await getWorkerOrder(pendingOrder.id)
    const captured = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock },
      now: pending!.holdDeadlineAt!,
    })
    const held = await getWorkerOrder(pendingOrder.id)
    expect(captured.settled).toBe(1)
    expect(captured.refunded).toBe(0)
    expect(held?.status).toBe("reconciling")
    expect(held?.fiberStatus).toBe("Paid")
    expect(held?.providerStatus).toBe("pending")
    expect(held?.revealedPreimage).toBeTruthy()
    expect(node.calls.some((call) => call.method === "cancel_invoice")).toBe(
      false
    )

    let confirmed = false
    const resolving: Provider = {
      name: "mock",
      async purchase() {
        throw new Error("must requery the original request")
      },
      async requery(requestId) {
        confirmed = true
        return {
          status: "delivered",
          requestId,
          ref: "confirmed-after-capture",
        }
      },
    }
    const settled = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: resolving },
      now: new Date(pending!.holdDeadlineAt!.getTime() + 60_000),
    })
    const delivered = await getWorkerOrder(pendingOrder.id)
    expect(confirmed).toBe(true)
    expect(settled.refunded).toBe(0)
    expect(delivered?.status).toBe("delivered")
    expect(delivered?.providerRef).toBe("confirmed-after-capture")

    const lateDeliver = await placeOrder("08011111111")
    const lateProvider: Provider = {
      name: "mock",
      async purchase(req) {
        return {
          status: "pending",
          requestId: req.requestId,
          ref: req.requestId,
        }
      },
      async requery(requestId) {
        return { status: "delivered", requestId, ref: "delivered-at-deadline" }
      },
    }
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: lateProvider },
      now: QUOTED_AT,
    })
    const openLate = await getWorkerOrder(lateDeliver.id)
    node.setStatus(openLate!.paymentHash!, "Received")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: lateProvider },
      now: QUOTED_AT,
    })
    const latePending = await getWorkerOrder(lateDeliver.id)
    const settledLate = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: lateProvider },
      now: latePending!.holdDeadlineAt!,
    })
    expect(settledLate.settled).toBe(1)
    expect((await getWorkerOrder(lateDeliver.id))?.status).toBe("delivered")
  })

  test("surfaces settlement failure cleanly if Fiber cancelled the hold before settle", async () => {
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
    await runOnce(input)

    node.setStatus(open!.paymentHash!, "Cancelled")
    const failed = await runOnce(input)
    const order = await getWorkerOrder(placed.id)
    expect(failed.failures).toHaveLength(1)
    expect(order?.fiberStatus).toBe("Cancelled")
    expect(order?.lastError).toContain("manual reconciliation")

    const nextPass = await runOnce(input)
    expect(nextPass.failures).toEqual([])
  })

  test("holds scheduled top-ups past quote expiry until deliverAt and settles cleanly", async () => {
    const deliverAt = new Date(QUOTED_AT.getTime() + 30 * 60_000)
    const scheduled = await placeOrder("08011111111", QUOTED_AT, "mock", {
      deliverAt,
    })
    const node = new FiberNode()
    let now = QUOTED_AT
    const provider = new RecordingProvider(new MockProvider(() => now))

    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })
    const open = await getWorkerOrder(scheduled.id)
    node.setStatus(open!.paymentHash!, "Received")

    // Worker observes Received before quote expires and holds until deliverAt.
    now = new Date(QUOTED_AT.getTime() + 60_000)
    const observed = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now,
    })
    expect(observed.purchased).toBe(0)
    expect(observed.refunded).toBe(0)

    // Still held cleanly past quote expiry without purchasing early.
    now = new Date(QUOTED_AT.getTime() + QUOTE_TTL_MS + 60_000)
    const beforeSchedule = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now,
    })
    expect(beforeSchedule.purchased).toBe(0)
    expect(beforeSchedule.refunded).toBe(0)
    expect((await getWorkerOrder(scheduled.id))?.status).toBe(
      "awaiting_payment"
    )
    expect(provider.purchases).toEqual([])

    now = deliverAt
    const atSchedule = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now,
    })
    expect(atSchedule.settled).toBe(1)
    expect((await getWorkerOrder(scheduled.id))?.status).toBe("delivered")
    expect(provider.purchases).toHaveLength(1)
  })

  test("refunds an explicit provider failure at the deadline and records a make-good after capture", async () => {
    const node = new FiberNode()
    const explicit: Provider = {
      name: "mock",
      async purchase(req) {
        return {
          status: "pending",
          requestId: req.requestId,
          ref: req.requestId,
        }
      },
      async requery(requestId) {
        return { status: "failed", requestId, ref: "explicit-fail" }
      },
    }
    const failedOrder = await placeOrder("08011111111")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: explicit },
      now: QUOTED_AT,
    })
    const openFailed = await getWorkerOrder(failedOrder.id)
    node.setStatus(openFailed!.paymentHash!, "Received")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: explicit },
      now: QUOTED_AT,
    })
    const pendingFail = await getWorkerOrder(failedOrder.id)
    const refunded = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: explicit },
      now: pendingFail!.holdDeadlineAt!,
    })
    expect(refunded.refunded).toBe(1)
    expect((await getWorkerOrder(failedOrder.id))?.status).toBe("refunded")

    let requeries = 0
    const laterFail: Provider = {
      name: "mock",
      async purchase(req) {
        return {
          status: "pending",
          requestId: req.requestId,
          ref: req.requestId,
        }
      },
      async requery(requestId) {
        requeries += 1
        if (requeries < 2) {
          return { status: "pending", requestId, ref: requestId }
        }
        return { status: "failed", requestId, ref: "failed-after-capture" }
      },
    }
    const capturedOrder = await placeOrder("08033333333")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: laterFail },
      now: QUOTED_AT,
    })
    const openCaptured = await getWorkerOrder(capturedOrder.id)
    node.setStatus(openCaptured!.paymentHash!, "Received")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: laterFail },
      now: QUOTED_AT,
    })
    const waiting = await getWorkerOrder(capturedOrder.id)
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: laterFail },
      now: waiting!.holdDeadlineAt!,
    })
    const afterCapture = await getWorkerOrder(capturedOrder.id)
    expect(afterCapture?.status).toBe("reconciling")
    expect(afterCapture?.fiberStatus).toBe("Paid")
    const makeGood = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: laterFail },
      now: new Date(waiting!.holdDeadlineAt!.getTime() + 30_000),
    })
    const owed = await getWorkerOrder(capturedOrder.id)
    expect(makeGood.refunded).toBe(0)
    expect(owed?.status).toBe("reconciling")
    expect(owed?.providerStatus).toBe("failed")
    expect(owed?.fiberStatus).toBe("Paid")
    expect(owed?.lastError).toContain("make-good")
  })

  test("keeps a prepaid meter pending until a token exists", async () => {
    const placed = await placeOrder("1111111111111", QUOTED_AT, "mock", {
      product: "electricity",
      network: "ikeja-electric",
      variationCode: "prepaid",
    })
    const node = new FiberNode()
    const issued: { token?: string } = {}
    const provider: Provider = {
      name: "mock",
      async purchase(req) {
        return {
          status: "delivered",
          requestId: req.requestId,
          ref: "meter-ref",
          token: issued.token,
        }
      },
      async requery(requestId) {
        return {
          status: "delivered",
          requestId,
          ref: "meter-ref",
          token: issued.token,
        }
      },
    }
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })
    const open = await getWorkerOrder(placed.id)
    node.setStatus(open!.paymentHash!, "Received")
    const purchased = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: QUOTED_AT,
    })
    expect(purchased.settled).toBe(0)
    expect((await getWorkerOrder(placed.id))?.status).toBe("purchasing")
    expect(node.calls.some((call) => call.method === "settle_invoice")).toBe(
      false
    )

    issued.token = "1234-5678-9012-3456-7890"
    const confirmed = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now: new Date(QUOTED_AT.getTime() + 5_000),
    })
    const delivered = await getWorkerOrder(placed.id)
    expect(confirmed.settled).toBe(1)
    expect(delivered?.status).toBe("delivered")
    expect(delivered?.providerToken).toBe(issued.token)
  })

  test("caps order amount, open holds per payer, and isolates recipients across payers", async () => {
    await getDb()
      .insert(user)
      .values([
        {
          id: "payer-1",
          name: "Payer 1",
          email: "payer1@example.com",
        },
        {
          id: "payer-2",
          name: "Payer 2",
          email: "payer2@example.com",
        },
      ])
    await expect(
      placeOrder("08011111111", QUOTED_AT, "mock", { amountNgn: 200_001 })
    ).rejects.toBeInstanceOf(OrderConflict)

    await placeOrder("08011111111", QUOTED_AT, "mock", { userId: "payer-1" })
    await expect(
      placeOrder("08011111111", QUOTED_AT, "mock", { userId: "payer-1" })
    ).rejects.toThrow(/already has an open payment/)

    // A second independent payer can use the same sandbox number without locking out.
    const other = await placeOrder("08011111111", QUOTED_AT, "mock", {
      userId: "payer-2",
    })
    expect(other.recipient).toBe("08011111111")

    await placeOrder("08022222222", QUOTED_AT, "mock", { userId: "payer-1" })
    await placeOrder("08033333333", QUOTED_AT, "mock", { userId: "payer-1" })
    await expect(
      placeOrder("08044444444", QUOTED_AT, "mock", { userId: "payer-1" })
    ).rejects.toThrow(/3 open payments/)
  })

  test("skips getInvoice RPCs for held scheduled orders until deliverAt", async () => {
    const deliverAt = new Date(QUOTED_AT.getTime() + 45 * 60_000)
    const scheduled = await placeOrder("08011111111", QUOTED_AT, "mock", {
      deliverAt,
    })
    const node = new FiberNode()
    let now = QUOTED_AT
    const provider = new RecordingProvider(new MockProvider(() => now))

    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now,
    })
    const open = await getWorkerOrder(scheduled.id)
    node.setStatus(open!.paymentHash!, "Received")

    const spy = countingFiber(node)

    // First poll observes Received and holds without purchasing.
    now = new Date(QUOTED_AT.getTime() + 2_000)
    const observed = await runOnce({
      appSecret: APP_SECRET,
      fiber: spy.client,
      providers: { mock: provider },
      now,
    })
    expect(spy.getInvoiceHashes).toEqual([open!.paymentHash!])
    expect(observed.purchased).toBe(0)
    expect(observed.refunded).toBe(0)
    const held = await getWorkerOrder(scheduled.id)
    expect(held?.status).toBe("awaiting_payment")
    expect(held?.fiberStatus).toBe("Received")

    // 10 subsequent 2-second ticks before deliverAt issue zero getInvoice RPCs.
    spy.reset()
    for (let tick = 1; tick <= 10; tick += 1) {
      now = new Date(QUOTED_AT.getTime() + (tick + 1) * 2_000)
      const idle = await runOnce({
        appSecret: APP_SECRET,
        fiber: spy.client,
        providers: { mock: provider },
        now,
      })
      expect(idle.purchased).toBe(0)
      expect(idle.refunded).toBe(0)
    }
    expect(spy.getInvoiceHashes).toEqual([])
    expect(provider.purchases).toEqual([])

    // Reaching deliverAt verifies getInvoice once in watch before buyOrder, then once in settleOrder to confirm Paid.
    now = deliverAt
    const atSchedule = await runOnce({
      appSecret: APP_SECRET,
      fiber: spy.client,
      providers: { mock: provider },
      now,
    })
    expect(spy.getInvoiceHashes).toEqual([
      open!.paymentHash!,
      open!.paymentHash!,
    ])
    expect(atSchedule.purchased).toBe(1)
    expect(atSchedule.settled).toBe(1)
    expect(atSchedule.refunded).toBe(0)
    expect(provider.purchases).toHaveLength(1)
    expect((await getWorkerOrder(scheduled.id))?.status).toBe("delivered")
  })

  test("does not let 100 older held scheduled orders starve a 101st paid instant order", async () => {
    const node = new FiberNode()
    let now = QUOTED_AT
    const provider = new RecordingProvider(new MockProvider(() => now))

    await getDb().insert(user).values({
      id: "scheduled-payer",
      name: "Scheduled Payer",
      email: "scheduled@example.com",
    })
    const tick = await insertPriceTick({
      coingeckoUsd: 20,
      coingeckoNgn: 2000,
      binanceCkbUsdt: 21,
      fetchedAt: new Date(QUOTED_AT.getTime() - 1_000),
    })

    const deliverAt = new Date(QUOTED_AT.getTime() + 45 * 60_000)
    const holdDeadlineAt = new Date(QUOTED_AT.getTime() + 55 * 60_000)
    const quoteExpiresAt = new Date(QUOTED_AT.getTime() + QUOTE_TTL_MS)

    const scheduledRows = Array.from({ length: 100 }, (_, index) => {
      const hash = `0x${(index + 1).toString(16).padStart(64, "0")}`
      const invoice = node.createRawInvoice({
        paymentHash: hash,
        amount: "0x5f5e100",
        status: "Received",
      })
      const createdAt = new Date(QUOTED_AT.getTime() - (100 - index) * 1_000)
      const tokenHash = new Uint8Array(32)
      tokenHash[0] = (index >> 8) & 0xff
      tokenHash[1] = index & 0xff
      tokenHash[31] = 1
      return {
        capabilityTokenHash: tokenHash,
        userId: "scheduled-payer",
        deliverAt,
        status: "awaiting_payment" as const,
        product: "airtime" as const,
        network: "mtn" as const,
        recipient: `0809${String(index).padStart(7, "0")}`,
        currency: "NGN" as const,
        amount: 100,
        fee: 10,
        amountNgn: 100,
        feeNgn: 10,
        spread: 0.02,
        fiatPerCkb: 2000,
        amountShannons: 5_000_000n,
        priceTickId: tick.id,
        quotedAt: createdAt,
        quoteExpiresAt,
        paymentHash: hash,
        invoiceAddress: invoice.address,
        fiberStatus: "Received" as const,
        receivedAt: createdAt,
        holdDeadlineAt,
        provider: "mock" as const,
        createdAt,
        updatedAt: createdAt,
      }
    })
    await getDb().insert(orders).values(scheduledRows)

    const instant = await placeOrder("08011111111", QUOTED_AT)
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: provider },
      now,
    })
    const openInstant = await getWorkerOrder(instant.id)
    node.setStatus(openInstant!.paymentHash!, "Received")

    const spy = countingFiber(node)
    now = new Date(QUOTED_AT.getTime() + 2_000)
    const pass = await runOnce({
      appSecret: APP_SECRET,
      fiber: spy.client,
      providers: { mock: provider },
      now,
    })

    // Only the 101st instant order is polled (watch + post-settle confirmation); 0 RPCs for the 100 held scheduled orders.
    expect(spy.getInvoiceHashes).toEqual([
      openInstant!.paymentHash!,
      openInstant!.paymentHash!,
    ])
    expect(pass.purchased).toBe(1)
    expect(pass.settled).toBe(1)
    expect(pass.refunded).toBe(0)
    expect(pass.failures).toEqual([])
    expect((await getWorkerOrder(instant.id))?.status).toBe("delivered")
  })

  test("reconciling orders do not block new holds and explicit failures at deadline refund even from purchasing", async () => {
    const node = new FiberNode()
    let calls = 0
    const timeoutThenFail: Provider = {
      name: "mock",
      async purchase() {
        calls += 1
        throw new ProviderError("timed out", "timeout")
      },
      async requery(requestId) {
        return { status: "failed", requestId, ref: "late-explicit-fail" }
      },
    }
    const order = await placeOrder("08011111111")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: timeoutThenFail },
      now: QUOTED_AT,
    })
    const open = await getWorkerOrder(order.id)
    node.setStatus(open!.paymentHash!, "Received")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: timeoutThenFail },
      now: QUOTED_AT,
    })
    const pending = await getWorkerOrder(order.id)
    expect(pending?.status).toBe("purchasing")
    expect(calls).toBe(1)

    const atDeadline = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: timeoutThenFail },
      now: pending!.holdDeadlineAt!,
    })
    expect(atDeadline.refunded).toBe(1)
    expect((await getWorkerOrder(order.id))?.status).toBe("refunded")

    // Reconciling status no longer locks out recipient/payer hold capacity.
    await getDb().insert(user).values({
      id: "payer-reconcile",
      name: "Reconcile Payer",
      email: "reconcile@example.com",
    })
    const pendingProvider: Provider = {
      name: "mock",
      async purchase(req) {
        return {
          status: "pending",
          requestId: req.requestId,
          ref: req.requestId,
        }
      },
      async requery(requestId) {
        return { status: "pending", requestId, ref: requestId }
      },
    }
    const captured = await placeOrder("201000000000", QUOTED_AT, "mock", {
      userId: "payer-reconcile",
    })
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: pendingProvider },
      now: QUOTED_AT,
    })
    const capturedOpen = await getWorkerOrder(captured.id)
    node.setStatus(capturedOpen!.paymentHash!, "Received")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: pendingProvider },
      now: QUOTED_AT,
    })
    const heldCaptured = await getWorkerOrder(captured.id)
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: pendingProvider },
      now: heldCaptured!.holdDeadlineAt!,
    })
    expect((await getWorkerOrder(captured.id))?.status).toBe("reconciling")

    const nextOrder = await placeOrder("201000000000", QUOTED_AT, "mock", {
      userId: "payer-reconcile",
    })
    expect(nextOrder.recipient).toBe("201000000000")
  })

  test("readWorkerConfig allows omitting COINGECKO_API_KEY and refreshPrice backs off after failed polls", async () => {
    const config = readWorkerConfig({
      DATABASE_URL: "postgres://fibup_worker:fibup_worker@localhost:5432/fibup",
      APP_SECRET: "0".repeat(64),
    })
    expect(config.coinGeckoApiKey).toBeUndefined()

    let calls = 0
    let fail = true
    const fetchImpl = async (url: string) => {
      if (url.includes("coingecko.com")) {
        calls += 1
        if (fail) {
          return new Response("throttled", { status: 429 })
        }
        return new Response(
          JSON.stringify({
            "nervos-network": {
              usd: 0.002,
              ngn: 3.0,
              ghs: 0.024,
              kes: 0.258,
              gbp: 0.00158,
              eur: 0.00184,
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      }
      return new Response(
        JSON.stringify({ symbol: "CKBUSDT", price: "0.00201" }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    }

    const state = createRefreshScheduleState()
    const t0 = new Date("2026-12-16T00:00:00.000Z")
    const first = await refreshPrice({ fetchImpl, now: t0, state })
    expect(first.status).toBe("stale")
    expect(first.error).toContain("429")
    expect(calls).toBe(1)

    const t2s = new Date(t0.getTime() + 2_000)
    const duringCooldown = await refreshPrice({ fetchImpl, now: t2s, state })
    expect(duringCooldown.status).toBe("cached")
    expect(duringCooldown.error).toBeUndefined()
    expect(calls).toBe(1)

    fail = false
    const t5s = new Date(t0.getTime() + 5_000)
    const recovered = await refreshPrice({ fetchImpl, now: t5s, state })
    expect(recovered.status).toBe("stored")
    expect(calls).toBe(2)
  })

  test("refunds crash-recovered invalid purchase instead of settling, wipes preimage on Cancelled, and blocks demo-buyer on mainnet", async () => {
    const node = new FiberNode()
    const crashed = await placeOrder("08011111111", QUOTED_AT, "mock")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: new RecordingProvider() },
      now: QUOTED_AT,
    })
    const open = await getWorkerOrder(crashed.id)
    node.setStatus(open!.paymentHash!, "Received")
    await recordFiberStatus(crashed.id, {
      status: "Received",
      holdDeadlineAt: new Date(QUOTED_AT.getTime() + 300_000),
      now: QUOTED_AT,
    })
    await beginPurchase(crashed.id, newRequestId(QUOTED_AT), QUOTED_AT)

    const invalidRetry: Provider = {
      name: "mock",
      async purchase() {
        throw new ProviderError("bad recipient on retry", "invalid")
      },
      async requery() {
        throw new ProviderError("request id is unknown", "invalid")
      },
    }
    const refunded = await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: invalidRetry },
      now: QUOTED_AT,
    })
    expect(refunded.refunded).toBe(1)
    expect(refunded.settled).toBe(0)
    expect((await getWorkerOrder(crashed.id))?.status).toBe("refunded")
    expect(node.calls.some((c) => c.method === "settle_invoice")).toBe(false)

    // Preimage ciphertext is wiped if settleOrder sees Cancelled.
    const cancelledOrder = await placeOrder("08011111112", QUOTED_AT, "mock")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: new RecordingProvider() },
      now: QUOTED_AT,
    })
    const openCancel = await getWorkerOrder(cancelledOrder.id)
    node.setStatus(openCancel!.paymentHash!, "Received")
    node.holdSettle = true
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: new RecordingProvider() },
      now: QUOTED_AT,
    })
    node.setStatus(openCancel!.paymentHash!, "Cancelled")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: new RecordingProvider() },
      now: QUOTED_AT,
    })
    const cancelledAfterSettle = await getWorkerOrder(cancelledOrder.id)
    expect(cancelledAfterSettle?.preimageCiphertext).toBeNull()

    // Demo buyer refuses to spend when currency is mainnet Fibb.
    const mainnetOrder = await placeOrder("08011111113", QUOTED_AT, "mock")
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      providers: { mock: new RecordingProvider() },
      currency: "Fibb",
      now: QUOTED_AT,
    })
    let demoBuyerCalls = 0
    const buyerNode = {
      ...node.client(),
      dryRunPayment: async () => {
        demoBuyerCalls += 1
        throw new Error("should not run on Fibb")
      },
      sendInvoicePayment: async () => {
        demoBuyerCalls += 1
        throw new Error("should not run on Fibb")
      },
    }
    await runOnce({
      appSecret: APP_SECRET,
      fiber: node.client(),
      demoBuyerFiber: buyerNode as unknown as ReturnType<FiberNode["client"]>,
      providers: { mock: new RecordingProvider() },
      currency: "Fibb",
      now: QUOTED_AT,
    })
    expect(demoBuyerCalls).toBe(0)
    expect((await getWorkerOrder(mainnetOrder.id))?.status).toBe(
      "awaiting_payment"
    )
  })
})

function countingFiber(node: FiberNode) {
  const base = node.client()
  const getInvoiceHashes: string[] = []
  const client = new Proxy(base, {
    get(target, prop, receiver) {
      if (prop === "getInvoice") {
        return async (...args: Parameters<typeof base.getInvoice>) => {
          getInvoiceHashes.push(args[0])
          return target.getInvoice(...args)
        }
      }
      const value = Reflect.get(target, prop, receiver)
      return typeof value === "function" ? value.bind(target) : value
    },
  })
  return {
    client,
    getInvoiceHashes,
    reset() {
      getInvoiceHashes.length = 0
    },
  }
}
