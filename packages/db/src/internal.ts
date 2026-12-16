import { and, eq, inArray } from "drizzle-orm"
import type { SQL } from "drizzle-orm"
import type { PgUpdateSetSource } from "drizzle-orm/pg-core"

import { getDb, type Database } from "./client.ts"
import { publicOrderColumns } from "./order-columns.ts"
import {
  orderSecrets,
  orders,
  type OrderRow,
  type OrderSecretRow,
  type OrderStatus,
} from "./schema/index.ts"

export type DbLike = Pick<Database, "select" | "update" | "insert" | "delete">

export type PublicOrderRow = OrderRow

export type OrderWithSecretRow = {
  order: OrderRow
  secret: OrderSecretRow | null
}

export async function getOrderRow(
  id: string,
  db: DbLike = getDb()
): Promise<OrderRow | null> {
  const rows = await db.select().from(orders).where(eq(orders.id, id)).limit(1)
  return rows[0] ?? null
}

export async function getWorkerOrderRow(
  id: string,
  db: DbLike = getDb()
): Promise<OrderWithSecretRow | null> {
  const rows = await db
    .select({ order: orders, secret: orderSecrets })
    .from(orders)
    .leftJoin(orderSecrets, eq(orders.id, orderSecrets.orderId))
    .where(eq(orders.id, id))
    .limit(1)
  const row = rows[0]
  if (row === undefined) return null
  return { order: row.order, secret: row.secret }
}

export async function getOrderSecretRow(
  id: string,
  db: DbLike = getDb()
): Promise<OrderSecretRow | null> {
  const rows = await db
    .select()
    .from(orderSecrets)
    .where(eq(orderSecrets.orderId, id))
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
