import { describe, expect, test } from "bun:test"
import type {
  ListenOrderEventsCallbacks,
  OrderEvent,
  OrderEventListenerHandle,
} from "@workspace/db/events"
import type { PublicOrder } from "@workspace/db/web"

import { OrderEventHub } from "@/lib/order-stream"
import { createOrderStreamResponse } from "@/lib/order-stream-response"

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function makeOrder(
  id: string,
  overrides: Partial<PublicOrder> = {}
): PublicOrder {
  const now = new Date("2026-01-01T00:00:00.000Z")
  return {
    id,
    userId: "user-1",
    payRequestId: null,
    deliverAt: null,
    status: "awaiting_payment",
    asset: "CKB",
    product: "airtime",
    network: "mtn",
    recipient: "08012345678",
    variationCode: null,
    currency: "NGN",
    amountMinor: 100_000,
    feeMinor: 2_000,
    amountUsdCents: 67,
    spread: 0.02,
    fiatPerCkb: 10,
    amountShannons: 10_000_000_000n,
    priceTickId: "00000000-0000-4000-8000-000000000001",
    quotedAt: now,
    quoteExpiresAt: new Date(now.getTime() + 600_000),
    paymentHash: null,
    hashAlgorithm: "ckb_hash",
    revealedPreimage: null,
    invoiceAddress: "fibt1test",
    fiberStatus: "Open",
    receivedAt: null,
    holdDeadlineAt: null,
    demoPayStatus: "none",
    demoPayRequestedAt: null,
    demoPayError: null,
    demoDryRunFeeShannons: null,
    demoDryRunHops: null,
    provider: "mock",
    requestId: null,
    providerStatus: "waiting",
    providerRef: null,
    providerToken: null,
    attemptCount: 0,
    nextCheckAt: null,
    lastError: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

type FakeConnection = {
  emit: (event: OrderEvent) => void
  disconnect: (error?: unknown) => void
  closed: boolean
}

function createListenHarness() {
  const connections: FakeConnection[] = []
  const connectTimestamps: number[] = []
  let failNextAttempts = 0

  const listen = async (
    _databaseUrl: string,
    onEvent: (event: OrderEvent) => void,
    callbacks: ListenOrderEventsCallbacks
  ): Promise<OrderEventListenerHandle> => {
    connectTimestamps.push(Date.now())
    if (failNextAttempts > 0) {
      failNextAttempts -= 1
      throw new Error("simulated postgres unreachable")
    }
    const conn: FakeConnection = {
      closed: false,
      emit: (event) => {
        if (!conn.closed) onEvent(event)
      },
      disconnect: (error = new Error("socket dropped")) => {
        if (conn.closed) return
        conn.closed = true
        callbacks.onDisconnect?.(error)
      },
    }
    connections.push(conn)
    callbacks.onConnect?.()
    return {
      close: async () => {
        conn.closed = true
      },
    }
  }

  return {
    listen,
    connections,
    connectTimestamps,
    setFailNextAttempts: (count: number) => {
      failNextAttempts = count
    },
    latestConnection: () => connections[connections.length - 1],
  }
}

async function readChunkWithTimeout(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  timeoutMs = 500
): Promise<string | null> {
  const decoder = new TextDecoder()
  const result = await Promise.race([
    reader
      .read()
      .then((chunk) => (chunk.done ? null : decoder.decode(chunk.value))),
    sleep(timeoutMs).then(() => "__TIMEOUT__"),
  ])
  if (result === "__TIMEOUT__") {
    throw new Error("Timed out waiting for SSE chunk")
  }
  return result
}

describe("OrderEventHub & SSE stream", () => {
  test("reconnects with bounded exponential backoff while subscribers exist and stops when last subscriber leaves", async () => {
    const harness = createListenHarness()
    const hub = new OrderEventHub({
      databaseUrl: () => "postgres://test/fibup",
      listen: harness.listen,
      fetchOrder: async (id) => makeOrder(id),
      baseReconnectDelayMs: 25,
      maxReconnectDelayMs: 60,
      fallbackPollMs: 1_000,
    })

    const unsub = hub.subscribeOrder("order-1", () => {})
    await sleep(15)
    expect(hub.getHealth()).toBe("healthy")
    expect(harness.connections.length).toBe(1)

    // Drop LISTEN and fail the next 2 reconnect attempts so backoff grows and bounds
    harness.setFailNextAttempts(2)
    harness.latestConnection()?.disconnect()
    expect(hub.getHealth()).toBe("degraded")

    // Wait for retries (25ms + 50ms + 60ms = ~135ms) plus margin
    await sleep(220)
    expect(hub.getHealth()).toBe("healthy")
    expect(harness.connections.length).toBe(2)
    // 1 initial + 2 failed + 1 recovered = 4 attempts
    expect(harness.connectTimestamps.length).toBe(4)

    // Now drop LISTEN, fail future attempts, and unsubscribe last subscriber
    harness.setFailNextAttempts(10)
    harness.latestConnection()?.disconnect()
    expect(hub.getHealth()).toBe("degraded")

    const attemptsBeforeUnsub = harness.connectTimestamps.length
    unsub()
    expect(hub.getHealth()).toBe("idle")
    expect(hub.getSubscriberCount()).toBe(0)

    // Wait well past backoff delay: no further reconnect attempts should happen
    await sleep(140)
    expect(harness.connectTimestamps.length).toBe(attemptsBeforeUnsub)
    expect(hub.getHealth()).toBe("idle")

    await hub.close()
  })

  test("activates coalesced fallback polling only while degraded, runs one-shot catch-up on recovery, and stops polling when healthy", async () => {
    const harness = createListenHarness()
    const fetchCounts = new Map<string, number>()
    let orderVersion = 1

    const hub = new OrderEventHub({
      databaseUrl: () => "postgres://test/fibup",
      listen: harness.listen,
      fetchOrder: async (id) => {
        fetchCounts.set(id, (fetchCounts.get(id) ?? 0) + 1)
        return makeOrder(id, {
          status: orderVersion === 1 ? "awaiting_payment" : "purchasing",
          updatedAt: new Date(1_700_000_000_000 + orderVersion * 1_000),
        })
      },
      baseReconnectDelayMs: 90,
      maxReconnectDelayMs: 90,
      fallbackPollMs: 30,
    })

    const snapshotsA: PublicOrder[] = []
    const snapshotsB: PublicOrder[] = []
    const unsubA = hub.subscribeOrder("order-1", (o) => snapshotsA.push(o))
    const unsubB = hub.subscribeOrder("order-1", (o) => snapshotsB.push(o))

    await sleep(15)
    expect(hub.getHealth()).toBe("healthy")

    // While healthy, waiting > 2 fallback poll intervals must emit 0 DB queries
    await sleep(80)
    expect(fetchCounts.get("order-1") ?? 0).toBe(0)

    // Simulate LISTEN disconnect while reconnect is delayed (90ms) and fallback polls every 30ms
    harness.latestConnection()?.disconnect()
    expect(hub.getHealth()).toBe("degraded")

    await sleep(75)
    const readsDuringDegraded = fetchCounts.get("order-1") ?? 0
    // Should have polled at least once (coalesced across both subscribers)
    expect(readsDuringDegraded).toBeGreaterThanOrEqual(1)
    expect(snapshotsA.length).toBe(readsDuringDegraded)
    expect(snapshotsB.length).toBe(readsDuringDegraded)

    // Mutate order right before LISTEN recovers so catch-up delivers it
    orderVersion = 2
    await sleep(50)
    expect(hub.getHealth()).toBe("healthy")

    const readsRightAfterRecovery = fetchCounts.get("order-1") ?? 0
    expect(readsRightAfterRecovery).toBeGreaterThan(readsDuringDegraded)
    expect(snapshotsA[snapshotsA.length - 1]?.status).toBe("purchasing")
    expect(snapshotsB[snapshotsB.length - 1]?.status).toBe("purchasing")

    // Wait > 2 fallback poll intervals after recovery: 0 additional queries
    await sleep(80)
    expect(fetchCounts.get("order-1")).toBe(readsRightAfterRecovery)

    unsubA()
    unsubB()
    await hub.close()
  })

  test("50 concurrent SSE streams on 10 orders emit 0 steady-state DB queries when healthy and 1 query per order update instead of 5", async () => {
    const harness = createListenHarness()
    let totalDbQueries = 0
    const queriesPerOrder = new Map<string, number>()
    const orderStore = new Map<string, PublicOrder>()

    for (let i = 0; i < 10; i += 1) {
      const id = `00000000-0000-4000-8000-0000000000${String(i).padStart(2, "0")}`
      orderStore.set(id, makeOrder(id))
    }

    const hub = new OrderEventHub({
      databaseUrl: () => "postgres://test/fibup",
      listen: harness.listen,
      fetchOrder: async (id) => {
        totalDbQueries += 1
        queriesPerOrder.set(id, (queriesPerOrder.get(id) ?? 0) + 1)
        return orderStore.get(id) ?? null
      },
      fallbackPollMs: 25,
      baseReconnectDelayMs: 50,
      maxReconnectDelayMs: 100,
    })

    const readers: ReadableStreamDefaultReader<Uint8Array>[] = []
    const orderIds = [...orderStore.keys()]

    // Open 50 concurrent SSE streams (5 viewers per order across 10 orders)
    for (const orderId of orderIds) {
      const initial = orderStore.get(orderId)!
      for (let viewer = 0; viewer < 5; viewer += 1) {
        const controller = new AbortController()
        const request = new Request(
          `http://localhost/api/orders/${orderId}/stream`,
          { signal: controller.signal }
        )
        const response = createOrderStreamResponse({
          initial,
          request,
          hub,
          keepaliveMs: 60_000,
        })
        const reader = response.body!.getReader()
        // Drain initial SSE frame
        const initialFrame = await readChunkWithTimeout(reader)
        expect(initialFrame).toContain("event: order\ndata: ")
        readers.push(reader)
      }
    }

    await sleep(15)
    expect(hub.getHealth()).toBe("healthy")
    expect(hub.getSubscriberCount()).toBe(50)

    // Steady state: wait 4x the fallback poll interval -> 0 DB queries!
    await sleep(100)
    expect(totalDbQueries).toBe(0)

    // Emit 1 mutation per order (10 mutations total across 50 streams)
    for (const orderId of orderIds) {
      const updated = makeOrder(orderId, {
        status: "purchasing",
        updatedAt: new Date("2026-01-01T00:01:00.000Z"),
      })
      orderStore.set(orderId, updated)
      harness.latestConnection()?.emit({
        orderId,
        status: "purchasing",
        kind: "updated",
      })
    }

    // All 50 streams should receive the updated SSE frame
    const receivedFrames = await Promise.all(
      readers.map((reader) => readChunkWithTimeout(reader))
    )
    for (const frame of receivedFrames) {
      expect(frame).toContain("event: order\ndata: ")
      expect(frame).toContain('"status":"purchasing"')
    }

    // Exactly 1 DB query per order mutation (10 total, NOT 50!)
    expect(totalDbQueries).toBe(10)
    for (const orderId of orderIds) {
      expect(queriesPerOrder.get(orderId)).toBe(1)
    }

    // Clean up all 50 streams via ReadableStream.cancel()
    await Promise.all(readers.map((reader) => reader.cancel()))
    expect(hub.getSubscriberCount()).toBe(0)
    expect(hub.getHealth()).toBe("idle")

    await hub.close()
  })

  test("cancelling the ReadableStream without aborting request.signal clears intervals and removes the hub subscriber", async () => {
    const harness = createListenHarness()
    const hub = new OrderEventHub({
      databaseUrl: () => "postgres://test/fibup",
      listen: harness.listen,
      fetchOrder: async (id) => makeOrder(id),
    })

    const originalSetInterval = globalThis.setInterval
    const originalClearInterval = globalThis.clearInterval
    const activeIntervals = new Set<ReturnType<typeof setInterval>>()

    globalThis.setInterval = ((
      handler: Parameters<typeof setInterval>[0],
      timeout?: number,
      ...args: unknown[]
    ) => {
      const id = originalSetInterval(handler, timeout, ...(args as []))
      activeIntervals.add(id)
      return id
    }) as typeof setInterval

    globalThis.clearInterval = ((id?: ReturnType<typeof setInterval>) => {
      if (id !== undefined) {
        activeIntervals.delete(id)
      }
      return originalClearInterval(id)
    }) as typeof clearInterval

    try {
      const abortController = new AbortController()
      const request = new Request(
        "http://localhost/api/orders/order-cancel/stream",
        { signal: abortController.signal }
      )
      const response = createOrderStreamResponse({
        initial: makeOrder("order-cancel"),
        request,
        hub,
        keepaliveMs: 15_000,
      })

      const reader = response.body!.getReader()
      const first = await readChunkWithTimeout(reader)
      expect(first).toContain("event: order\ndata: ")
      expect(hub.getSubscriberCount()).toBe(1)
      expect(activeIntervals.size).toBe(1)
      expect(abortController.signal.aborted).toBe(false)

      // Cancel the ReadableStream WITHOUT aborting request.signal
      await reader.cancel()

      expect(abortController.signal.aborted).toBe(false)
      expect(hub.getSubscriberCount()).toBe(0)
      expect(activeIntervals.size).toBe(0)
      expect(hub.getHealth()).toBe("idle")
    } finally {
      globalThis.setInterval = originalSetInterval
      globalThis.clearInterval = originalClearInterval
      await hub.close()
    }
  })

  test("regression: slow DB reads never overlap for the same order ID and rerun once for queued events", async () => {
    const harness = createListenHarness()
    let inFlight = 0
    let maxConcurrent = 0
    let fetchCount = 0
    let currentStatus: PublicOrder["status"] = "awaiting_payment"
    let resolveFirstFetch!: () => void
    const firstFetchGate = new Promise<void>((resolve) => {
      resolveFirstFetch = resolve
    })

    const hub = new OrderEventHub({
      databaseUrl: () => "postgres://test/fibup",
      listen: harness.listen,
      fetchOrder: async (id) => {
        fetchCount += 1
        inFlight += 1
        if (inFlight > maxConcurrent) {
          maxConcurrent = inFlight
        }
        try {
          if (fetchCount === 1) {
            await firstFetchGate
          } else {
            await sleep(15)
          }
          return makeOrder(id, {
            status: currentStatus,
            updatedAt: new Date(1_700_000_000_000 + fetchCount * 1_000),
          })
        } finally {
          inFlight -= 1
        }
      },
      fallbackPollMs: 20,
      baseReconnectDelayMs: 500,
      maxReconnectDelayMs: 500,
    })

    const received: PublicOrder[] = []
    const unsub = hub.subscribeOrder("order-slow", (order) => {
      received.push(order)
    })

    await sleep(15)
    expect(hub.getHealth()).toBe("healthy")

    // Health gate check: while healthy, fallback poll interval must NOT fire
    await sleep(60)
    expect(fetchCount).toBe(0)

    // Trigger first slow read via NOTIFY
    currentStatus = "purchasing"
    harness.latestConnection()?.emit({
      orderId: "order-slow",
      status: "purchasing",
      kind: "updated",
    })
    await sleep(10)
    expect(fetchCount).toBe(1)
    expect(inFlight).toBe(1)

    // While first read is still in flight, fire 3 more updates AND a degraded poll tick
    currentStatus = "delivered"
    harness.latestConnection()?.emit({
      orderId: "order-slow",
      status: "settling",
      kind: "updated",
    })
    harness.latestConnection()?.emit({
      orderId: "order-slow",
      status: "delivered",
      kind: "updated",
    })
    harness.latestConnection()?.disconnect()
    await sleep(55) // > 2 fallback poll ticks while read #1 is still blocked

    // In-flight guard MUST prevent any overlapping reads
    expect(maxConcurrent).toBe(1)
    expect(fetchCount).toBe(1)

    // Release read #1 -> pendingRerun should trigger sequential read #2
    resolveFirstFetch()
    await sleep(50)

    expect(maxConcurrent).toBe(1)
    expect(fetchCount).toBeGreaterThanOrEqual(2)
    expect(received[received.length - 1]?.status).toBe("delivered")

    unsub()
    await hub.close()
  })

  test("waitForEvent remains compatible across LISTEN disconnect and reconnect", async () => {
    const harness = createListenHarness()
    const hub = new OrderEventHub({
      databaseUrl: () => "postgres://test/fibup",
      listen: harness.listen,
      fetchOrder: async (id) => makeOrder(id),
      baseReconnectDelayMs: 25,
      maxReconnectDelayMs: 50,
    })

    const waitPromise = hub.waitForEvent("order-402", 500)
    await sleep(15)
    expect(hub.getHealth()).toBe("healthy")

    // Drop LISTEN while waitForEvent is pending
    harness.latestConnection()?.disconnect()
    expect(hub.getHealth()).toBe("degraded")

    // Wait for reconnect, then emit event on the new connection
    await sleep(60)
    expect(hub.getHealth()).toBe("healthy")
    harness.latestConnection()?.emit({
      orderId: "order-402",
      status: "awaiting_payment",
      kind: "updated",
    })

    const event = await waitPromise
    expect(event).toEqual({
      orderId: "order-402",
      status: "awaiting_payment",
      kind: "updated",
    })
    expect(hub.getSubscriberCount()).toBe(0)
    expect(hub.getHealth()).toBe("idle")

    await hub.close()
  })

  test("recovers from idle wedge when a new subscriber arrives while an abandoned connect is in flight", async () => {
    let resolveFirstListen!: (handle: OrderEventListenerHandle) => void
    let connectCalls = 0
    const closedHandles: string[] = []

    const hub = new OrderEventHub({
      databaseUrl: () => "postgres://test/fibup",
      listen: async () => {
        connectCalls += 1
        const callId = connectCalls
        if (callId === 1) {
          return await new Promise<OrderEventListenerHandle>((resolve) => {
            resolveFirstListen = resolve
          })
        }
        return {
          close: async () => {
            closedHandles.push(`conn-${callId}`)
          },
        }
      },
      fetchOrder: async (id) => makeOrder(id),
    })

    const unsub1 = hub.subscribeOrder("order-1", () => {})
    await sleep(5)
    // Drop the last subscriber while the initial listen is still pending
    unsub1()
    expect(hub.getHealth()).toBe("idle")

    // New subscriber joins before the first listen resolves
    const unsub2 = hub.subscribeOrder("order-2", () => {})
    resolveFirstListen({
      close: async () => {
        closedHandles.push("conn-1")
      },
    })

    await sleep(25)
    expect(connectCalls).toBe(2)
    expect(hub.getHealth()).toBe("healthy")
    expect(closedHandles).toContain("conn-1")

    unsub2()
    await hub.close()
  })

  test("scheduleConnectCatchUp performs a single catch-up read once LISTEN connects", async () => {
    let fetchCount = 0
    let releaseListen!: (handle: OrderEventListenerHandle) => void
    const hub = new OrderEventHub({
      databaseUrl: () => "postgres://test/fibup",
      listen: () =>
        new Promise<OrderEventListenerHandle>((resolve) => {
          releaseListen = resolve
        }),
      fetchOrder: async (id) => {
        fetchCount += 1
        return makeOrder(id, { status: "awaiting_payment" })
      },
    })

    const snapshots: PublicOrder[] = []
    const unsub = hub.subscribeOrder("order-catchup", (o) => snapshots.push(o))
    hub.scheduleConnectCatchUp("order-catchup")
    expect(fetchCount).toBe(0)

    releaseListen({ close: async () => {} })
    await sleep(25)
    expect(hub.getHealth()).toBe("healthy")
    expect(fetchCount).toBe(1)
    expect(snapshots.length).toBe(1)

    unsub()
    await hub.close()
  })

  test("closes SSE stream on reconciling with failed providerStatus", async () => {
    const harness = createListenHarness()
    const hub = new OrderEventHub({
      databaseUrl: () => "postgres://test/fibup",
      listen: harness.listen,
      fetchOrder: async (id) => makeOrder(id),
    })

    const controller = new AbortController()
    const request = new Request(
      "http://localhost/api/orders/order-reconcile-fail/stream",
      { signal: controller.signal }
    )
    const response = createOrderStreamResponse({
      initial: makeOrder("order-reconcile-fail", {
        status: "reconciling",
        providerStatus: "failed",
      }),
      request,
      hub,
    })

    const reader = response.body!.getReader()
    const first = await readChunkWithTimeout(reader)
    expect(first).toContain('"status":"reconciling"')
    const eof = await reader.read()
    expect(eof.done).toBe(true)
    expect(hub.getSubscriberCount()).toBe(0)

    await hub.close()
  })
})
