import { eq } from "drizzle-orm"

import { getDb } from "../client.ts"
import { OrderConflict } from "../errors.ts"
import { orders, payRequests, savedRecipients, user } from "../schema/index.ts"

const COMPRESSED_PUBKEY_PATTERN = /^(02|03)[0-9a-f]{64}$/i

export async function migrateAnonymousUserData(
  fromUserId: string,
  toUserId: string
): Promise<void> {
  if (!fromUserId || !toUserId || fromUserId === toUserId) return
  const now = new Date()
  await getDb().transaction(async (tx) => {
    await tx
      .update(orders)
      .set({ userId: toUserId, updatedAt: now })
      .where(eq(orders.userId, fromUserId))
    await tx
      .update(savedRecipients)
      .set({ userId: toUserId, updatedAt: now })
      .where(eq(savedRecipients.userId, fromUserId))
    await tx
      .update(payRequests)
      .set({ creatorUserId: toUserId, updatedAt: now })
      .where(eq(payRequests.creatorUserId, fromUserId))
  })
}

export async function updateUserFiberPubkey(
  userId: string,
  rawPubkey: string
): Promise<string | null> {
  if (!userId.trim()) throw new OrderConflict("userId is required")
  const cleaned = rawPubkey.trim().toLowerCase()
  const value = cleaned.length === 0 ? null : cleaned
  if (value !== null && !COMPRESSED_PUBKEY_PATTERN.test(value)) {
    throw new OrderConflict(
      "Fiber pubkey must be a 66-character compressed secp256k1 hex key starting with 02 or 03"
    )
  }
  await getDb()
    .update(user)
    .set({ fiberPubkey: value, updatedAt: new Date() })
    .where(eq(user.id, userId))
  return value
}
