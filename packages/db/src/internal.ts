import { and, eq, inArray } from "drizzle-orm"
import type { SQL } from "drizzle-orm"

import { getDb } from "./client.ts"
import { publicOrderColumns } from "./order-columns.ts"
import {
  orders,
  type OrderPatch,
  type OrderRow,
  type OrderStatus,
} from "./schema/index.ts"

export type PublicOrderRow = Omit<
  OrderRow,
  "preimageCiphertext" | "preimageNonce" | "preimageTag" | "invoiceClaimedAt"
>

export async function getOrderRow(id: string): Promise<OrderRow | null> {
  const rows = await getDb()
    .select()
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1)
  return rows[0] ?? null
}

export async function getPublicOrderRow(
  id: string
): Promise<PublicOrderRow | null> {
  const rows = await getDb()
    .select(publicOrderColumns)
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1)
  return rows[0] ?? null
}

export async function updateOrder(
  id: string,
  from: readonly OrderStatus[],
  patch: OrderPatch,
  extra?: SQL
): Promise<OrderRow | null> {
  const rows = await getDb()
    .update(orders)
    .set(patch)
    .where(and(eq(orders.id, id), inArray(orders.status, [...from]), extra))
    .returning()
  return rows[0] ?? null
}
