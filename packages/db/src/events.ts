import { sql } from "drizzle-orm"
import postgres from "postgres"

import { getDb } from "./client.ts"
import { ORDER_STATUSES, type OrderStatus } from "./schema/index.ts"

export const ORDER_EVENTS_CHANNEL = "fibup_orders"

export type OrderEvent = {
  orderId: string
  status: OrderStatus
  kind: "created" | "updated"
}

export async function notifyOrderEvent(event: OrderEvent): Promise<void> {
  const payload = JSON.stringify(event)
  await getDb().execute(
    sql`SELECT pg_notify(${ORDER_EVENTS_CHANNEL}, ${payload})`
  )
}

export type OrderEventListenerHandle = {
  close: () => Promise<void>
}

export type ListenOrderEventsCallbacks = {
  onError?: (error: unknown) => void
  onDisconnect?: (error: unknown) => void
  onConnect?: () => void
}

export type ListenOrderEventsClient = {
  unsafe: (query: string) => Promise<unknown>
  end: (options?: { timeout?: number }) => Promise<void>
}

export type ListenOrderEventsOptions = {
  createClient?: (
    databaseUrl: string,
    options: postgres.Options<Record<string, postgres.PostgresType>>
  ) => ListenOrderEventsClient
}

export async function listenOrderEvents(
  databaseUrl: string,
  onEvent: (event: OrderEvent) => void,
  onErrorOrCallbacks?: ((error: unknown) => void) | ListenOrderEventsCallbacks,
  options?: ListenOrderEventsOptions
): Promise<OrderEventListenerHandle> {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to listen for order events")
  }
  const callbacks: ListenOrderEventsCallbacks =
    typeof onErrorOrCallbacks === "function"
      ? { onError: onErrorOrCallbacks, onDisconnect: onErrorOrCallbacks }
      : (onErrorOrCallbacks ?? {})
  const onError = callbacks.onError
  const onDisconnect = callbacks.onDisconnect ?? callbacks.onError
  const onConnect = callbacks.onConnect

  let closed = false
  let listening = false

  const createClient =
    options?.createClient ??
    ((
      url: string,
      clientOptions: postgres.Options<Record<string, postgres.PostgresType>>
    ) => postgres(url, clientOptions))

  const client = createClient(databaseUrl, {
    max: 1,
    idle_timeout: null,
    max_lifetime: null,
    fetch_types: false,
    keep_alive: 30,
    onnotice: () => {},
    onnotify: (channel, rawPayload) => {
      if (closed || channel !== ORDER_EVENTS_CHANNEL) return
      const parsed = parseOrderEvent(rawPayload)
      if (parsed !== null) {
        try {
          onEvent(parsed)
        } catch (error) {
          onError?.(error)
        }
      }
    },
    onclose: (connectionId) => {
      if (closed || !listening) return
      closed = true
      void client.end({ timeout: 0 }).catch(() => undefined)
      onDisconnect?.(
        new Error(
          `Postgres LISTEN connection ${connectionId} closed unexpectedly`
        )
      )
    },
  })

  try {
    await client.unsafe(`LISTEN ${ORDER_EVENTS_CHANNEL}`)
    listening = true
    onConnect?.()
    return {
      close: async () => {
        if (closed) return
        closed = true
        try {
          await client.unsafe(`UNLISTEN ${ORDER_EVENTS_CHANNEL}`)
        } catch (error) {
          onError?.(error)
        } finally {
          await client.end({ timeout: 2 }).catch((error) => onError?.(error))
        }
      },
    }
  } catch (error) {
    closed = true
    await client.end({ timeout: 2 }).catch(() => undefined)
    throw error
  }
}

function parseOrderEvent(raw: string): OrderEvent | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== "object" || parsed === null) return null
    const record = parsed as Record<string, unknown>
    if (
      typeof record.orderId !== "string" ||
      typeof record.status !== "string" ||
      !(ORDER_STATUSES as readonly string[]).includes(record.status) ||
      (record.kind !== "created" && record.kind !== "updated")
    ) {
      return null
    }
    return {
      orderId: record.orderId,
      status: record.status as OrderStatus,
      kind: record.kind,
    }
  } catch {
    return null
  }
}
