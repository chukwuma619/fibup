import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test"

import { paymentHash, randomPreimage } from "@workspace/fiber"
import { QUOTE_TTL_MS } from "@workspace/pricing"
import { lagosRequestId, newRequestId } from "@workspace/providers"

import { getDb } from "../src/client.ts"
import { OrderConflict } from "../src/errors.ts"
import { ORDER_EVENTS_CHANNEL } from "../src/events.ts"
import {
  MAX_ORDER_AMOUNT_USD_CENTS,
  DEMO_PAY_MAX_PER_PAYER,
  MAX_OPEN_ANONYMOUS_HOLDS,
  MAX_OPEN_HOLDS_PER_PAYER,
} from "../src/limits.ts"
import { orderSecrets, orders, user } from "../src/schema/index.ts"
import { openTestDatabase, type TestDatabase } from "../src/testing.ts"
import {
  createOrder,
  createPayRequest,
  createSavedRecipient,
  getPayRequestBySlug,
  listSavedRecipients,
  readOrder,
  requestDemoPay,
} from "../src/web/index.ts"
import {
  attachInvoice,
  beginCapture,
  beginPurchase,
  beginRefund,
  claimCreatingInvoice,
  expireUnpaidOrder,
  getWorkerOrder,
  insertPriceTick,
  markCaptureFailed,
  markCaptured,
  markDelivered,
  recordFiberStatus,
  recordProviderResult,
  scheduleCaptureCheck,
  scheduleRequery,
  sealUnpaidOrder,
  storePreimage,
} from "../src/worker/index.ts"

const QUOTED_AT = new Date("2026-12-07T12:00:00.000Z")
const AFTER_EXPIRY = new Date(QUOTED_AT.getTime() + QUOTE_TTL_MS + 1_000)
const APP_SECRET = new Uint8Array(32).fill(7)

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

async function seedOrder(
  options: {
    recipient?: string
    userId?: string
    now?: Date
  } = {}
) {
  const now = options.now ?? QUOTED_AT
  const tick = await insertPriceTick({
    coingeckoUsd: 20,
    coingeckoNgn: 2000,
    binanceCkbUsdt: 21,
    fetchedAt: new Date(now.getTime() - 1_000),
  })
  return createOrder({
    product: "airtime",
    network: "mtn",
    recipient: options.recipient ?? "08011111111",
    currency: "NGN",
    amountMinor: 10_000,
    priceTickId: tick.id,
    provider: "mock",
    userId: options.userId,
    quotedAt: now,
    now,
  })
}

async function seedUser(id: string) {
  await getDb()
    .insert(user)
    .values({
      id,
      name: `User ${id}`,
      email: `${id}@example.test`,
      emailVerified: true,
    })
}

async function attachHeldInvoice(
  orderId: string,
  now: Date = QUOTED_AT
): Promise<Uint8Array> {
  const preimage = randomPreimage()
  const hash = paymentHash(preimage, "ckb_hash")
  await storePreimage(orderId, {
    preimage,
    paymentHash: hash,
    appSecret: APP_SECRET,
    now,
  })
  await attachInvoice(orderId, {
    invoiceAddress: `fibb1${orderId.replaceAll("-", "")}`,
    now,
  })
  return preimage
}

async function moveToPurchasing(orderId: string, now: Date = QUOTED_AT) {
  const preimage = await attachHeldInvoice(orderId, now)
  await recordFiberStatus(orderId, {
    status: "Received",
    holdDeadlineAt: new Date(now.getTime() + 60_000),
    now,
  })
  const requestId = newRequestId(now)
  const purchasing = await beginPurchase(orderId, requestId, now)
  expect(purchasing?.status).toBe("purchasing")
  return { preimage, requestId }
}

describe("unpaid order expiration helpers", () => {
  test("expireUnpaidOrder enforces quote and fiberStatus guards and notifies on expiration", async () => {
    const { order } = await seedOrder()
    const events: string[] = []
    const unlisten = await database.client.listen(
      ORDER_EVENTS_CHANNEL,
      (payload) => {
        events.push(payload)
      }
    )

    try {
      await expect(
        expireUnpaidOrder(order.id, new Date(QUOTED_AT.getTime() + 1_000))
      ).rejects.toThrow(new OrderConflict("quote has not expired"))

      await attachHeldInvoice(order.id)
      const beforeExpireEvents = events.length

      const expired = await expireUnpaidOrder(order.id, AFTER_EXPIRY)
      expect(expired?.status).toBe("expired")
      expect(expired?.fiberStatus).toBe("Cancelled")
      expect(expired?.preimageCiphertext).toBeNull()
      expect(expired?.invoiceClaimedAt).toBeNull()
      expect(expired?.nextCheckAt).toBeNull()
      expect(events.length).toBe(beforeExpireEvents + 1)

      // Idempotent return on an already-expired order without emitting another event.
      const again = await expireUnpaidOrder(order.id, AFTER_EXPIRY)
      expect(again?.status).toBe("expired")
      expect(events.length).toBe(beforeExpireEvents + 1)
    } finally {
      await unlisten()
    }
  })

  test("expireUnpaidOrder rejects held invoices and returns null for unknown or purchasing orders", async () => {
    expect(
      await expireUnpaidOrder(
        "00000000-0000-0000-0000-000000000000",
        AFTER_EXPIRY
      )
    ).toBeNull()

    const { order: held } = await seedOrder({ recipient: "08011111112" })
    await attachHeldInvoice(held.id)
    await recordFiberStatus(held.id, {
      status: "Received",
      holdDeadlineAt: new Date(QUOTED_AT.getTime() + 60_000),
      now: QUOTED_AT,
    })

    await expect(expireUnpaidOrder(held.id, AFTER_EXPIRY)).rejects.toThrow(
      new OrderConflict(
        "a held or paid invoice cannot expire; cancel or settle it"
      )
    )

    const { order: purchasing } = await seedOrder({ recipient: "08011111113" })
    await moveToPurchasing(purchasing.id)
    expect(await expireUnpaidOrder(purchasing.id, AFTER_EXPIRY)).toBeNull()
  })

  test("sealUnpaidOrder seals cancelled or expired invoices, preserves fiberStatus, and enforces guards", async () => {
    const { order } = await seedOrder()

    await expect(sealUnpaidOrder(order.id, QUOTED_AT)).rejects.toThrow(
      new OrderConflict("only a cancelled or expired invoice can be sealed")
    )

    await attachHeldInvoice(order.id)
    await expect(sealUnpaidOrder(order.id, QUOTED_AT)).rejects.toThrow(
      new OrderConflict("only a cancelled or expired invoice can be sealed")
    )

    await recordFiberStatus(order.id, { status: "Expired", now: QUOTED_AT })

    const events: string[] = []
    const unlisten = await database.client.listen(
      ORDER_EVENTS_CHANNEL,
      (payload) => {
        events.push(payload)
      }
    )

    try {
      const sealed = await sealUnpaidOrder(order.id, QUOTED_AT)
      expect(sealed?.status).toBe("expired")
      expect(sealed?.fiberStatus).toBe("Expired")
      expect(sealed?.preimageCiphertext).toBeNull()
      expect(events.length).toBe(1)

      const again = await sealUnpaidOrder(order.id, QUOTED_AT)
      expect(again?.status).toBe("expired")
      expect(events.length).toBe(1)
    } finally {
      await unlisten()
    }
  })
})

describe("retry scheduling helpers", () => {
  test("scheduleRequery updates nextCheckAt, attemptCount, and preserves lastError without emitting events", async () => {
    const { order } = await seedOrder()
    expect(
      await scheduleRequery(order.id, {
        nextCheckAt: new Date(QUOTED_AT.getTime() + 5_000),
        now: QUOTED_AT,
      })
    ).toBeNull()

    await moveToPurchasing(order.id)

    const events: string[] = []
    const unlisten = await database.client.listen(
      ORDER_EVENTS_CHANNEL,
      (payload) => {
        events.push(payload)
      }
    )

    try {
      const firstCheck = new Date(QUOTED_AT.getTime() + 10_000)
      const first = await scheduleRequery(order.id, {
        nextCheckAt: firstCheck,
        error: "provider timeout",
        now: QUOTED_AT,
      })
      expect(first?.attemptCount).toBe(1)
      expect(first?.nextCheckAt?.getTime()).toBe(firstCheck.getTime())
      expect(first?.lastError).toBe("provider timeout")
      expect(events).toHaveLength(0)

      const secondCheck = new Date(QUOTED_AT.getTime() + 20_000)
      const second = await scheduleRequery(order.id, {
        nextCheckAt: secondCheck,
        now: new Date(QUOTED_AT.getTime() + 11_000),
      })
      expect(second?.attemptCount).toBe(2)
      expect(second?.nextCheckAt?.getTime()).toBe(secondCheck.getTime())
      expect(second?.lastError).toBe("provider timeout")
      expect(events).toHaveLength(0)
    } finally {
      await unlisten()
    }
  })

  test("scheduleCaptureCheck guards reconciling/pending state, preserves lastError, and does not emit events", async () => {
    const { order } = await seedOrder()
    const { preimage } = await moveToPurchasing(order.id)

    expect(
      await scheduleCaptureCheck(order.id, {
        nextCheckAt: new Date(QUOTED_AT.getTime() + 5_000),
        now: QUOTED_AT,
      })
    ).toBeNull()

    await beginCapture(order.id, { now: QUOTED_AT })
    await markCaptured(order.id, {
      preimage,
      appSecret: APP_SECRET,
      nextCheckAt: new Date(QUOTED_AT.getTime() + 5_000),
      now: QUOTED_AT,
    })

    const events: string[] = []
    const unlisten = await database.client.listen(
      ORDER_EVENTS_CHANNEL,
      (payload) => {
        events.push(payload)
      }
    )

    try {
      const check1 = new Date(QUOTED_AT.getTime() + 15_000)
      const first = await scheduleCaptureCheck(order.id, {
        nextCheckAt: check1,
        error: "still pending",
        now: new Date(QUOTED_AT.getTime() + 6_000),
      })
      expect(first?.attemptCount).toBe(1)
      expect(first?.nextCheckAt?.getTime()).toBe(check1.getTime())
      expect(first?.lastError).toBe("still pending")
      expect(events).toHaveLength(0)

      const check2 = new Date(QUOTED_AT.getTime() + 30_000)
      const second = await scheduleCaptureCheck(order.id, {
        nextCheckAt: check2,
        now: new Date(QUOTED_AT.getTime() + 16_000),
      })
      expect(second?.attemptCount).toBe(2)
      expect(second?.lastError).toBe("still pending")
      expect(events).toHaveLength(0)
    } finally {
      await unlisten()
    }

    await markCaptureFailed(order.id, {
      ref: "provider-fail-ref",
      now: QUOTED_AT,
    })
    expect(
      await scheduleCaptureCheck(order.id, {
        nextCheckAt: new Date(QUOTED_AT.getTime() + 45_000),
        now: new Date(QUOTED_AT.getTime() + 20_000),
      })
    ).toBeNull()
  })
})

describe("web order lookup and capacity helpers", () => {
  test("readOrder validates UUID and capability token", async () => {
    const { order, capabilityToken } = await seedOrder()

    const loaded = await readOrder(order.id, capabilityToken)
    expect(loaded?.id).toBe(order.id)

    expect(await readOrder(order.id, "")).toBeNull()
    expect(await readOrder(order.id, "wrong-token")).toBeNull()
    expect(await readOrder("not-a-uuid", capabilityToken)).toBeNull()
    expect(
      await readOrder("00000000-0000-0000-0000-000000000000", capabilityToken)
    ).toBeNull()
  })

  test("assertOpenHoldCapacity enforces recipient, authenticated payer, and anonymous limits", async () => {
    // 1. Recipient limit (1 open hold per recipient)
    const { order: first } = await seedOrder({ recipient: "08030000001" })
    await expect(seedOrder({ recipient: "08030000001" })).rejects.toThrow(
      new OrderConflict(
        "This number or meter already has an open payment. Wait for it to finish before starting another."
      )
    )

    // Expiring frees capacity for the same recipient.
    await expireUnpaidOrder(first.id, AFTER_EXPIRY)
    await expect(seedOrder({ recipient: "08030000001" })).resolves.toBeDefined()

    // 2. Authenticated payer limit (MAX_OPEN_HOLDS_PER_PAYER)
    await seedUser("payer-1")
    for (let i = 0; i < MAX_OPEN_HOLDS_PER_PAYER; i += 1) {
      await seedOrder({
        userId: "payer-1",
        recipient: `0804000000${i}`,
      })
    }
    await expect(
      seedOrder({ userId: "payer-1", recipient: "08040000099" })
    ).rejects.toThrow(
      new OrderConflict(
        `You already have ${MAX_OPEN_HOLDS_PER_PAYER} open payments. Finish one before starting another.`
      )
    )

    // 3. Anonymous payer limit (MAX_OPEN_ANONYMOUS_HOLDS)
    // One anonymous order (08030000001) is already open above.
    for (let i = 1; i < MAX_OPEN_ANONYMOUS_HOLDS; i += 1) {
      await seedOrder({
        recipient: `080500000${String(i).padStart(2, "0")}`,
      })
    }
    await expect(seedOrder({ recipient: "08050000999" })).rejects.toThrow(
      new OrderConflict(
        "Too many open payments right now. Wait for one to finish and try again."
      )
    )
  })

  test("recordFiberStatus handles orphaned creating_invoice and clears preimage on Cancelled", async () => {
    const { order } = await seedOrder({ recipient: "08060000001" })
    const preimage = randomPreimage()
    await storePreimage(order.id, {
      preimage,
      paymentHash: paymentHash(preimage, "ckb_hash"),
      appSecret: APP_SECRET,
      now: QUOTED_AT,
    })

    const cancelled = await recordFiberStatus(order.id, {
      status: "Cancelled",
      now: AFTER_EXPIRY,
    })
    expect(cancelled?.fiberStatus).toBe("Cancelled")
    expect(cancelled?.preimageCiphertext).toBeNull()

    const sealed = await sealUnpaidOrder(order.id, AFTER_EXPIRY)
    expect(sealed?.status).toBe("expired")
  })

  test("beginRefund refuses to cancel an active purchasing order with a requestId", async () => {
    const { order } = await seedOrder({ recipient: "08060000002" })
    await moveToPurchasing(order.id)
    expect(await beginRefund(order.id, QUOTED_AT)).toBeNull()
  })

  test("requestDemoPay enforces per-payer cap on sessionless 402 orders and maxShannons cap", async () => {
    await seedUser("demo-caller")
    const tick = await insertPriceTick({
      coingeckoUsd: 0.01,
      coingeckoNgn: 15,
      binanceCkbUsdt: 0.01,
      fetchedAt: QUOTED_AT,
    })

    const createdOrders: Array<{ id: string; token: string }> = []
    for (let i = 0; i <= DEMO_PAY_MAX_PER_PAYER; i += 1) {
      const created = await createOrder({
        product: "airtime",
        network: "mtn",
        recipient: `0807000000${i}`,
        currency: "NGN",
        amountMinor: 10_000,
        priceTickId: tick.id,
        provider: "mock",
        quotedAt: QUOTED_AT,
        now: QUOTED_AT,
      })
      await attachHeldInvoice(created.order.id)
      createdOrders.push({
        id: created.order.id,
        token: created.capabilityToken,
      })
    }

    const oversized = await requestDemoPay(
      createdOrders[0]!.id,
      { capabilityToken: createdOrders[0]!.token, userId: "demo-caller" },
      { now: QUOTED_AT, maxShannons: 10n }
    )
    expect(oversized.ok).toBe(false)
    if (!oversized.ok) expect(oversized.status).toBe(409)

    for (let i = 0; i < DEMO_PAY_MAX_PER_PAYER; i += 1) {
      const ok = await requestDemoPay(
        createdOrders[i]!.id,
        { capabilityToken: createdOrders[i]!.token, userId: "demo-caller" },
        { now: QUOTED_AT }
      )
      expect(ok.ok).toBe(true)
    }
    const limited = await requestDemoPay(
      createdOrders[DEMO_PAY_MAX_PER_PAYER]!.id,
      {
        capabilityToken: createdOrders[DEMO_PAY_MAX_PER_PAYER]!.token,
        userId: "demo-caller",
      },
      { now: QUOTED_AT }
    )
    expect(limited.ok).toBe(false)
    if (!limited.ok) expect(limited.status).toBe(429)
  })

  test("createOrder locks pay_requests atomically to prevent concurrent double orders", async () => {
    await seedUser("payer-a")
    await seedUser("payer-b")
    const tick = await insertPriceTick({
      coingeckoUsd: 0.01,
      coingeckoNgn: 15,
      binanceCkbUsdt: 0.01,
      fetchedAt: QUOTED_AT,
    })
    const req = await createPayRequest({
      requesterName: "Ada",
      product: "airtime",
      network: "mtn",
      recipient: "08011111111",
      currency: "NGN",
      amountMinor: 50_000,
      now: QUOTED_AT,
    })

    const first = await createOrder({
      product: "airtime",
      network: "mtn",
      recipient: "08011111111",
      currency: "NGN",
      amountMinor: 50_000,
      priceTickId: tick.id,
      provider: "mock",
      userId: "payer-a",
      payRequestId: req.id,
      quotedAt: QUOTED_AT,
      now: QUOTED_AT,
    })
    const reloaded = await getPayRequestBySlug(req.slug)
    expect(reloaded?.request.latestOrderId).toBe(first.order.id)

    await expect(
      createOrder({
        product: "airtime",
        network: "mtn",
        recipient: "08011111111",
        currency: "NGN",
        amountMinor: 50_000,
        priceTickId: tick.id,
        provider: "mock",
        userId: "payer-b",
        payRequestId: req.id,
        quotedAt: QUOTED_AT,
        now: QUOTED_AT,
      })
    ).rejects.toThrow("already in progress")
  })

  test("createOrder embeds canonical GH, KE, GB, and FR networks and quotes directly from live 6-currency ticks", async () => {
    const tick = await insertPriceTick({
      coingeckoUsd: 0.01,
      coingeckoNgn: 15,
      coingeckoGhs: 0.12,
      coingeckoKes: 1.29,
      coingeckoGbp: 0.0079,
      coingeckoEur: 0.0092,
      binanceCkbUsdt: 0.01,
      fetchedAt: QUOTED_AT,
    })

    const gh = await createOrder({
      product: "electricity",
      network: "ecg-ghana",
      recipient: "1111111111111",
      variationCode: "prepaid",
      currency: "GHS",
      amountMinor: 1_200,
      priceTickId: tick.id,
      provider: "mock",
      quotedAt: QUOTED_AT,
      now: QUOTED_AT,
    })
    expect(gh.order.network).toBe("ecg-ghana")
    expect(gh.order.currency).toBe("GHS")
    expect(gh.order.amountMinor).toBe(1_200)
    expect(gh.order.feeMinor).toBe(24)
    expect(gh.order.amountUsdCents).toBe(100)
    expect(gh.order.fiatPerCkb).toBe(0.12)
    expect(gh.order.amountShannons).toBe(10_200_000_000n)

    const ke = await createOrder({
      product: "data",
      network: "safaricom",
      recipient: "08011111111",
      variationCode: "ke-saf-5gb",
      currency: "KES",
      amountMinor: 12_900,
      priceTickId: tick.id,
      provider: "mock",
      quotedAt: QUOTED_AT,
      now: QUOTED_AT,
    })
    expect(ke.order.network).toBe("safaricom")
    expect(ke.order.currency).toBe("KES")
    expect(ke.order.fiatPerCkb).toBe(1.29)
    expect(ke.order.amountShannons).toBe(10_200_000_000n)

    const gb = await createOrder({
      product: "tv",
      network: "sky-uk",
      recipient: "1212121212",
      variationCode: "gb-sky-entertainment",
      currency: "GBP",
      amountMinor: 1_000,
      priceTickId: tick.id,
      provider: "mock",
      quotedAt: QUOTED_AT,
      now: QUOTED_AT,
    })
    expect(gb.order.network).toBe("sky-uk")
    expect(gb.order.currency).toBe("GBP")
    expect(gb.order.amountMinor).toBe(1_000)
    expect(gb.order.feeMinor).toBe(20)
    expect(gb.order.fiatPerCkb).toBe(0.0079)

    const fr = await createOrder({
      product: "airtime",
      network: "orange-france",
      recipient: "0612345678",
      currency: "EUR",
      amountMinor: 1_000,
      priceTickId: tick.id,
      provider: "mock",
      quotedAt: QUOTED_AT,
      now: QUOTED_AT,
    })
    expect(fr.order.network).toBe("orange-france")
    expect(fr.order.currency).toBe("EUR")
    expect(fr.order.fiatPerCkb).toBe(0.0092)
    expect(tick.rates.EUR).toBe(0.0092)
  })

  test("enforces USD risk cap, CHECK constraints, order_secrets lifecycle, and saved_recipients upsert", async () => {
    await seedUser("cap-user")
    const tick = await insertPriceTick({
      coingeckoUsd: 0.01,
      coingeckoNgn: 15,
      coingeckoGbp: 0.0079,
      binanceCkbUsdt: 0.01,
      fetchedAt: QUOTED_AT,
    })

    // Over $150 USD equivalent rejected
    await expect(
      createOrder({
        product: "airtime",
        network: "mtn",
        recipient: "08011111111",
        currency: "USD",
        amountMinor: MAX_ORDER_AMOUNT_USD_CENTS + 1,
        priceTickId: tick.id,
        provider: "mock",
        quotedAt: QUOTED_AT,
        now: QUOTED_AT,
      })
    ).rejects.toThrow("maximum amount of $150")

    // SQL CHECK constraints reject negative/zero amounts even on raw SQL inserts
    await expect(
      database.client.query(
        `INSERT INTO orders (
          capability_token_hash, product, network, recipient, currency,
          amount_minor, fee_minor, amount_usd_cents, spread, fiat_per_ckb,
          amount_shannons, price_tick_id, quoted_at, quote_expires_at, provider
        ) VALUES (
          '\\x01', 'airtime', 'mtn', '08011111111', 'USD',
          0, 0, 100, 0.02, 0.01,
          100000000, $1, $2, $3, 'mock'
        )`,
        [tick.id, QUOTED_AT, new Date(QUOTED_AT.getTime() + 60_000)]
      )
    ).rejects.toThrow("orders_amount_minor_pos")

    // order_secrets lifecycle: claimed + encrypted while held, deleted on delivery
    const { order } = await createOrder({
      product: "airtime",
      network: "mtn",
      recipient: "08011111119",
      currency: "NGN",
      amountMinor: 50_000,
      priceTickId: tick.id,
      provider: "mock",
      userId: "cap-user",
      quotedAt: QUOTED_AT,
      now: QUOTED_AT,
    })
    const claimed = await claimCreatingInvoice(QUOTED_AT)
    expect(claimed?.id).toBe(order.id)
    expect(claimed?.invoiceClaimedAt).not.toBeNull()

    const preimage = randomPreimage()
    const hash = paymentHash(preimage, "ckb_hash")
    const stored = await storePreimage(order.id, {
      preimage,
      paymentHash: hash,
      appSecret: APP_SECRET,
      now: QUOTED_AT,
    })
    expect(stored?.preimageCiphertext).not.toBeNull()

    const rowsInSecrets = await getDb().select().from(orderSecrets)
    expect(rowsInSecrets).toHaveLength(1)

    await attachInvoice(order.id, {
      invoiceAddress: "fib1qqtest",
      now: QUOTED_AT,
    })
    await recordFiberStatus(order.id, {
      status: "Received",
      holdDeadlineAt: new Date(QUOTED_AT.getTime() + 60_000),
      now: QUOTED_AT,
    })
    const reqId = lagosRequestId(QUOTED_AT, "cap")
    await beginPurchase(order.id, reqId, QUOTED_AT)
    await recordProviderResult(
      order.id,
      { status: "delivered", ref: "mock-1" },
      QUOTED_AT
    )
    const delivered = await markDelivered(order.id, {
      preimage,
      appSecret: APP_SECRET,
      now: QUOTED_AT,
    })
    expect(delivered?.status).toBe("delivered")
    expect(delivered?.preimageCiphertext).toBeNull()
    expect(await getDb().select().from(orderSecrets)).toHaveLength(0)
    const reloaded = await getWorkerOrder(order.id)
    expect(reloaded?.preimageCiphertext).toBeNull()

    // saved_recipients upserts on (user_id, product, network, recipient)
    await createSavedRecipient({
      userId: "cap-user",
      label: "Mom Phone",
      product: "airtime",
      network: "mtn",
      recipient: "08011111111",
      currency: "NGN",
      defaultAmountMinor: 100_000,
      now: QUOTED_AT,
    })
    await createSavedRecipient({
      userId: "cap-user",
      label: "Mom Updated",
      product: "airtime",
      network: "mtn",
      recipient: "08011111111",
      currency: "NGN",
      defaultAmountMinor: 200_000,
      now: new Date(QUOTED_AT.getTime() + 1_000),
    })
    const recipients = await listSavedRecipients("cap-user")
    expect(recipients).toHaveLength(1)
    expect(recipients[0]?.label).toBe("Mom Updated")
    expect(recipients[0]?.defaultAmountMinor).toBe(200_000)

    void orders
  })
})
