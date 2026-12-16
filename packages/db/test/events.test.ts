import { describe, expect, test } from "bun:test"
import type postgres from "postgres"

import {
  ORDER_EVENTS_CHANNEL,
  listenOrderEvents,
  type ListenOrderEventsClient,
  type OrderEvent,
} from "../src/events.ts"

type CapturedOptions = postgres.Options<Record<string, postgres.PostgresType>>

function makeMockClient(
  behavior: {
    onUnsafe?: (query: string) => Promise<unknown>
    onEnd?: (options?: { timeout?: number }) => Promise<void>
  } = {}
) {
  let capturedOptions: CapturedOptions | null = null
  const queries: string[] = []
  let endCalls = 0

  const createClient = (
    _url: string,
    options: CapturedOptions
  ): ListenOrderEventsClient => {
    capturedOptions = options
    return {
      unsafe: async (query: string) => {
        queries.push(query)
        if (behavior.onUnsafe) {
          return behavior.onUnsafe(query)
        }
        return []
      },
      end: async (endOptions?: { timeout?: number }) => {
        endCalls += 1
        if (behavior.onEnd) {
          return behavior.onEnd(endOptions)
        }
      },
    }
  }

  return {
    createClient,
    getOptions: () => capturedOptions,
    queries,
    getEndCalls: () => endCalls,
  }
}

describe("listenOrderEvents", () => {
  test("listens on fibup_orders, dispatches parsed events, and ignores invalid or other-channel payloads", async () => {
    const mock = makeMockClient()
    const received: OrderEvent[] = []
    let connectCount = 0

    const handle = await listenOrderEvents(
      "postgres://user:pass@localhost:5432/fibup",
      (event) => received.push(event),
      {
        onConnect: () => {
          connectCount += 1
        },
      },
      { createClient: mock.createClient }
    )

    expect(connectCount).toBe(1)
    expect(mock.queries).toEqual([`LISTEN ${ORDER_EVENTS_CHANNEL}`])

    const opts = mock.getOptions()
    expect(opts?.max).toBe(1)
    expect(opts?.idle_timeout).toBeNull()
    expect(opts?.max_lifetime).toBeNull()

    // Valid event
    opts?.onnotify?.(
      ORDER_EVENTS_CHANNEL,
      JSON.stringify({
        orderId: "order-1",
        status: "awaiting_payment",
        kind: "created",
      }),
      123
    )
    // Wrong channel
    opts?.onnotify?.(
      "other_channel",
      JSON.stringify({
        orderId: "order-2",
        status: "delivered",
        kind: "updated",
      }),
      123
    )
    // Malformed payload
    opts?.onnotify?.(ORDER_EVENTS_CHANNEL, "not-json", 123)

    expect(received).toEqual([
      { orderId: "order-1", status: "awaiting_payment", kind: "created" },
    ])

    await handle.close()
    expect(mock.queries).toEqual([
      `LISTEN ${ORDER_EVENTS_CHANNEL}`,
      `UNLISTEN ${ORDER_EVENTS_CHANNEL}`,
    ])
    expect(mock.getEndCalls()).toBe(1)
  })

  test("triggers disconnect callback when the underlying postgres connection closes unexpectedly", async () => {
    const mock = makeMockClient()
    const disconnects: unknown[] = []

    await listenOrderEvents(
      "postgres://user:pass@localhost:5432/fibup",
      () => {},
      {
        onDisconnect: (error) => disconnects.push(error),
      },
      { createClient: mock.createClient }
    )

    // Simulate unexpected socket drop from postgres.js
    mock.getOptions()?.onclose?.(42)
    // Duplicate close events should be ignored
    mock.getOptions()?.onclose?.(42)

    expect(disconnects.length).toBe(1)
    expect(disconnects[0]).toBeInstanceOf(Error)
    expect(mock.getEndCalls()).toBe(1)
  })

  test("supports legacy 3-argument onError callback on unexpected disconnect", async () => {
    const mock = makeMockClient()
    const errors: unknown[] = []

    await listenOrderEvents(
      "postgres://user:pass@localhost:5432/fibup",
      () => {},
      (error) => errors.push(error),
      { createClient: mock.createClient }
    )

    mock.getOptions()?.onclose?.(7)
    expect(errors.length).toBe(1)
    expect(errors[0]).toBeInstanceOf(Error)
  })

  test("does not invoke onDisconnect during intentional close()", async () => {
    const disconnects: unknown[] = []
    let capturedOnClose: ((id: number) => void) | undefined

    const mock = makeMockClient({
      onEnd: async () => {
        capturedOnClose?.(9)
      },
    })

    const handle = await listenOrderEvents(
      "postgres://user:pass@localhost:5432/fibup",
      () => {},
      {
        onDisconnect: (error) => disconnects.push(error),
      },
      {
        createClient: (url, opts) => {
          capturedOnClose = opts.onclose
          return mock.createClient(url, opts)
        },
      }
    )

    await handle.close()
    expect(disconnects.length).toBe(0)
  })

  test("ends client and rethrows when initial LISTEN fails", async () => {
    const mock = makeMockClient({
      onUnsafe: async () => {
        throw new Error("connection refused")
      },
    })
    const disconnects: unknown[] = []

    await expect(
      listenOrderEvents(
        "postgres://user:pass@localhost:5432/fibup",
        () => {},
        {
          onDisconnect: (error) => disconnects.push(error),
        },
        { createClient: mock.createClient }
      )
    ).rejects.toThrow("connection refused")

    expect(disconnects.length).toBe(0)
    expect(mock.getEndCalls()).toBe(1)
  })
})
