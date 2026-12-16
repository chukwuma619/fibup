import { and, eq, inArray } from "drizzle-orm"
import type { SQL } from "drizzle-orm"
import type { PgUpdateSetSource } from "drizzle-orm/pg-core"

import { getDb, type Database } from "./client.ts"
import { publicOrderColumns } from "./order-columns.ts"
import { orders, type OrderRow, type OrderStatus } from "./schema/index.ts"

export type DbLike = Pick<Database, "select" | "update">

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
  patch: PgUpdateSetSource<typeof orders>,
  extra?: SQL,
  db: DbLike = getDb()
): Promise<OrderRow | null> {
  const rows = await db
    .update(orders)
    .set(patch)
    .where(and(eq(orders.id, id), inArray(orders.status, [...from]), extra))
    .returning()
  return rows[0] ?? null
}
