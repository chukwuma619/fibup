import { sql } from "drizzle-orm"
import postgres from "postgres"

import { getDb } from "./client.ts"
import type { OrderStatus } from "./schema/index.ts"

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

export async function listenOrderEvents(
  databaseUrl: string,
  onEvent: (event: OrderEvent) => void,
  onError?: (error: unknown) => void
): Promise<{ close: () => Promise<void> }> {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to listen for order events")
  }
  const client = postgres(databaseUrl, { max: 1, onnotice: () => {} })
  try {
    const subscription = await client.listen(
      ORDER_EVENTS_CHANNEL,
      (rawPayload) => {
        const parsed = parseOrderEvent(rawPayload)
        if (parsed !== null) {
          onEvent(parsed)
        }
      }
    )
    return {
      close: async () => {
        try {
          await subscription.unlisten()
        } catch (error) {
          onError?.(error)
        } finally {
          await client.end({ timeout: 2 }).catch((error) => onError?.(error))
        }
      },
    }
  } catch (error) {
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
