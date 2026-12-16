import { and, eq } from "drizzle-orm"

import { getDb } from "../client.ts"
import { orders, payRequests, savedRecipients, user } from "../schema/index.ts"

export async function migrateAnonymousUserData(
  fromUserId: string,
  toUserId: string
): Promise<void> {
  if (!fromUserId || !toUserId || fromUserId === toUserId) return
  const now = new Date()
  await getDb().transaction(async (tx) => {
    const anonRows = await tx
      .select({ id: user.id })
      .from(user)
      .where(and(eq(user.id, fromUserId), eq(user.isAnonymous, true)))
      .limit(1)
    if (anonRows.length === 0) return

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
