import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test"

import { bytesToHex, paymentHash, randomPreimage } from "@workspace/fiber"
import { PriceError, lockQuote } from "@workspace/pricing"
import { QUOTE_TTL_MS, type PriceSources } from "@workspace/pricing"
import { lagosRequestId } from "@workspace/providers"

import { openTestDatabase, type TestDatabase } from "../src/testing.ts"
import {
  OrderConflict,
  createOrder,
  freshPriceTick,
  readOrder,
} from "../src/web/index.ts"
import {
  CLAIM_STALE_MS,
  attachInvoice,
  beginPurchase,
  beginRefund,
  claimCreatingInvoice,
  decryptOrderPreimage,
  expireUnpaidOrder,
  insertPriceTick,
  listHeldPastDeadline,
  listLatePayments,
  markDelivered,
  markRefunded,
  recordFiberStatus,
  recordProviderResult,
  sealUnpaidOrder,
  storePreimage,
} from "../src/worker/index.ts"

const FETCHED_AT = new Date("2026-12-07T12:00:00.000Z")
const QUOTED_AT = new Date(FETCHED_AT.getTime() + 30_000)
const SECRET = new Uint8Array(32).fill(7)
const METER_TOKEN = "12345678901234567890"

const sources: PriceSources = {
  coingeckoUsd: 20,
  coingeckoNgn: 2000,
  binanceCkbUsdt: 21,
  fetchedAt: FETCHED_AT,
}

let testDb: TestDatabase

beforeAll(async () => {
  testDb = await openTestDatabase()
})

afterAll(async () => {
  await testDb.close()
})

beforeEach(async () => {
  await testDb.reset()
})

describe("price ticks", () => {
  test("stores a verified tick and hides one that is older than 5 minutes", async () => {
    const tick = await insertPriceTick(sources)
    const quote = lockQuote({
      amountNgn: 100,
      tick: sources,
      quotedAt: QUOTED_AT,
    })

    expect(tick.impliedBinanceNgn).toBe(2100)
    expect(tick.coingeckoNgn).toBe(quote.ngnPerCkb)
    expect(await freshPriceTick(QUOTED_AT)).toMatchObject({ id: tick.id })
    expect(
      await freshPriceTick(new Date(FETCHED_AT.getTime() + 5 * 60 * 1000 + 1))
    ).toBeNull()
    await expect(
      insertPriceTick({ ...sources, binanceCkbUsdt: 22 })
    ).rejects.toBeInstanceOf(PriceError)
  })
})

describe("orders", () => {
  test("locks the quote from the tick and keeps the preimage off the public order", async () => {
    const { order, capabilityToken } = await placeOrder()
    const quote = lockQuote({
      amountNgn: 100,
      tick: sources,
      quotedAt: QUOTED_AT,
    })

    expect(order.amountShannons).toBe(quote.amountShannons)
    expect(order.feeNgn).toBe(quote.feeNgn)
    expect(order.quoteExpiresAt).toEqual(quote.quoteExpiresAt)
    expect(order.status).toBe("creating_invoice")
    expect(order).not.toHaveProperty("preimageCiphertext")
    expect(await readOrder(order.id, capabilityToken)).toMatchObject({
      id: order.id,
    })
    expect(await readOrder(order.id, `${capabilityToken}x`)).toBeNull()
    expect(await readOrder(order.id, "")).toBeNull()
  })

  test("rejects a recipient or variation the provider would reject", async () => {
    const tick = await insertPriceTick(sources)
    await expect(
      createOrder({
        product: "airtime",
        network: "mtn",
        recipient: "123",
        amountNgn: 100,
        priceTickId: tick.id,
        provider: "mock",
        quotedAt: QUOTED_AT,
        now: QUOTED_AT,
      })
    ).rejects.toThrow("10 to 16 digits")
    await expect(
      createOrder({
        product: "airtime",
        network: "mtn",
        recipient: "08011111111",
        variationCode: "mtn-1gb",
        amountNgn: 100,
        priceTickId: tick.id,
        provider: "mock",
        quotedAt: QUOTED_AT,
        now: QUOTED_AT,
      })
    ).rejects.toThrow("only valid for data")
  })

  test("settles only after the held preimage is revealed, then drops the ciphertext", async () => {
    const placed = await holdOrder()
    const wrong = randomPreimage()
    await recordProviderResult(placed.order.id, {
      status: "delivered",
      ref: "vtpass-1",
      token: METER_TOKEN,
    })

    await expect(
      markDelivered(placed.order.id, { preimage: wrong, appSecret: SECRET })
    ).rejects.toBeInstanceOf(OrderConflict)
    const delivered = await markDelivered(placed.order.id, {
      preimage: placed.preimage,
      appSecret: SECRET,
    })

    expect(delivered?.status).toBe("delivered")
    expect(delivered?.fiberStatus).toBe("Paid")
    expect(delivered?.revealedPreimage).toBe(placed.revealed)
    expect(delivered?.providerToken).toBe(METER_TOKEN)
    expect(decryptOrderPreimage(delivered!, SECRET)).toBeNull()
    await expect(
      recordFiberStatus(placed.order.id, { status: "Cancelled" })
    ).rejects.toBeInstanceOf(OrderConflict)
  })

  test("refunds a failed top-up and a held payment that arrives after the quote", async () => {
    const placed = await holdOrder()
    await recordProviderResult(placed.order.id, {
      status: "failed",
      ref: "vtpass-fail",
    })
    const refunded = await markRefunded(placed.order.id)

    expect(refunded?.status).toBe("refunded")
    expect(refunded?.fiberStatus).toBe("Cancelled")
    expect(decryptOrderPreimage(refunded!, SECRET)).toBeNull()

    const late = await receiveOrder()
    const afterQuote = new Date(QUOTED_AT.getTime() + QUOTE_TTL_MS + 1)
    expect(
      (await listLatePayments(afterQuote)).map((order) => order.id)
    ).toContain(late.order.id)
    await expect(
      beginPurchase(late.order.id, requestId(afterQuote), afterQuote)
    ).rejects.toBeInstanceOf(OrderConflict)
    expect((await beginRefund(late.order.id, afterQuote))?.status).toBe(
      "refunding"
    )
  })

  test("does not expire a Received hold when the invoice expiry would have passed", async () => {
    const placed = await receiveOrder()
    const later = new Date(QUOTED_AT.getTime() + QUOTE_TTL_MS + 1)
    await expect(
      expireUnpaidOrder(placed.order.id, later)
    ).rejects.toBeInstanceOf(OrderConflict)
    expect(
      (await listHeldPastDeadline(placed.deadline)).map((order) => order.id)
    ).toContain(placed.order.id)
    expect(
      await listHeldPastDeadline(new Date(placed.deadline.getTime() - 1))
    ).toEqual([])
  })

  test("seals an invoice Fiber has already cancelled and drops the preimage", async () => {
    const placed = await receiveOrder()
    await recordFiberStatus(placed.order.id, {
      status: "Cancelled",
      now: QUOTED_AT,
    })

    const sealed = await sealUnpaidOrder(placed.order.id, QUOTED_AT)

    expect(sealed?.status).toBe("expired")
    expect(sealed?.fiberStatus).toBe("Cancelled")
    expect(decryptOrderPreimage(sealed!, SECRET)).toBeNull()
    await expect(
      sealUnpaidOrder(placed.order.id, QUOTED_AT)
    ).resolves.toMatchObject({
      status: "expired",
    })
  })

  test("cancels an unpaid invoice only after the quote lock", async () => {
    const { order } = await placeOrder()
    await expect(expireUnpaidOrder(order.id, QUOTED_AT)).rejects.toThrow(
      "quote has not expired"
    )
    const expired = await expireUnpaidOrder(
      order.id,
      new Date(QUOTED_AT.getTime() + QUOTE_TTL_MS)
    )
    expect(expired?.status).toBe("expired")
    expect(expired?.fiberStatus).toBeNull()
  })

  test("claims one creating invoice at a time and skips a quote that has expired", async () => {
    const first = await placeOrder(new Date(QUOTED_AT.getTime()))
    const second = await placeOrder(new Date(QUOTED_AT.getTime() + 1))
    const claimAt = new Date(QUOTED_AT.getTime() + 1_000)

    expect((await claimCreatingInvoice(claimAt))?.id).toBe(first.order.id)
    expect(
      (await claimCreatingInvoice(new Date(claimAt.getTime() + 1)))?.id
    ).toBe(second.order.id)
    expect(
      await claimCreatingInvoice(new Date(claimAt.getTime() + 2))
    ).toBeNull()
    expect(
      (
        await claimCreatingInvoice(
          new Date(claimAt.getTime() + CLAIM_STALE_MS + 1)
        )
      )?.id
    ).toBe(first.order.id)
    expect(
      await claimCreatingInvoice(
        new Date(QUOTED_AT.getTime() + QUOTE_TTL_MS + 1)
      )
    ).toBeNull()
  })

  test("refuses to record Paid before the worker reveals the preimage", async () => {
    const placed = await holdOrder()
    await expect(
      recordFiberStatus(placed.order.id, { status: "Paid" })
    ).rejects.toThrow("cannot move from Received to Paid")
  })
})

async function placeOrder(now = QUOTED_AT) {
  const tick = await insertPriceTick({
    ...sources,
    fetchedAt: new Date(now.getTime() - 1_000),
  })
  return createOrder({
    product: "airtime",
    network: "mtn",
    recipient: "08011111111",
    amountNgn: 100,
    priceTickId: tick.id,
    provider: "mock",
    quotedAt: now,
    now,
  })
}

async function receiveOrder() {
  const placed = await placeOrder()
  const preimage = randomPreimage()
  const hash = paymentHash(preimage, "ckb_hash")
  const stored = await storePreimage(placed.order.id, {
    preimage,
    paymentHash: hash,
    appSecret: SECRET,
    now: QUOTED_AT,
  })
  if (decryptOrderPreimage(stored!, SECRET) === null) {
    throw new Error("preimage was not stored")
  }
  await attachInvoice(placed.order.id, {
    invoiceAddress: "fibt1holdinvoice",
    now: QUOTED_AT,
  })
  const deadline = new Date(QUOTED_AT.getTime() + 30 * 60 * 1000)
  const received = await recordFiberStatus(placed.order.id, {
    status: "Received",
    holdDeadlineAt: deadline,
    now: QUOTED_AT,
  })
  if (received === null) throw new Error("invoice was not received")
  return { order: received, preimage, revealed: bytesToHex(preimage), deadline }
}

async function holdOrder() {
  const received = await receiveOrder()
  const purchasing = await beginPurchase(
    received.order.id,
    requestId(QUOTED_AT),
    QUOTED_AT
  )
  if (purchasing === null) throw new Error("purchase did not start")
  return { ...received, order: purchasing }
}

function requestId(now: Date): string {
  return lagosRequestId(now, "pay")
}
