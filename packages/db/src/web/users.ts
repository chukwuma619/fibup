import { eq } from "drizzle-orm"

import { getDb } from "../client.ts"
import { orders, payRequests, savedRecipients } from "../schema/index.ts"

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
