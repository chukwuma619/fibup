import { and, desc, eq } from "drizzle-orm"

import { isFiatCurrency, normalizeTarget } from "@workspace/providers"

import { getDb } from "../client.ts"
import { OrderConflict } from "../errors.ts"
import {
  isUuid,
  requiredRow,
  requiredText,
  toSavedRecipient,
} from "../mappers.ts"
import { savedRecipients } from "../schema/index.ts"
import type { NewSavedRecipient, SavedRecipient } from "../types.ts"

export async function listSavedRecipients(
  userId: string
): Promise<SavedRecipient[]> {
  if (userId.trim().length === 0) return []
  const rows = await getDb()
    .select()
    .from(savedRecipients)
    .where(eq(savedRecipients.userId, userId))
    .orderBy(desc(savedRecipients.createdAt))
    .limit(50)
  return rows.map(toSavedRecipient)
}

export async function createSavedRecipient(
  input: NewSavedRecipient
): Promise<SavedRecipient> {
  const userId = requiredText(input.userId, "userId", 128)
  const label = requiredText(input.label, "label", 60)
  const target = normalizeTarget(input)
  if (!isFiatCurrency(input.currency)) {
    throw new OrderConflict("currency must be NGN, GHS, KES, GBP, EUR, or USD")
  }
  const defaultAmount =
    input.defaultAmount !== undefined ? input.defaultAmount : null
  if (
    defaultAmount !== null &&
    (!Number.isSafeInteger(defaultAmount) ||
      defaultAmount <= 0 ||
      defaultAmount > 1_000_000)
  ) {
    throw new OrderConflict("defaultAmount must be a positive whole number")
  }
  const now = input.now ?? new Date()
  const rows = await getDb()
    .insert(savedRecipients)
    .values({
      userId,
      label,
      product: target.product,
      network: target.network,
      recipient: target.recipient,
      variationCode: target.variationCode ?? null,
      currency: input.currency,
      defaultAmount,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  return toSavedRecipient(
    requiredRow(rows[0], "saved recipient insert returned no row")
  )
}

export async function deleteSavedRecipient(
  id: string,
  userId: string
): Promise<boolean> {
  if (!isUuid(id) || userId.trim().length === 0) return false
  const deleted = await getDb()
    .delete(savedRecipients)
    .where(and(eq(savedRecipients.id, id), eq(savedRecipients.userId, userId)))
    .returning({ id: savedRecipients.id })
  return deleted.length > 0
}
