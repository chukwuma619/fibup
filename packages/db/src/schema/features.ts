import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core"

import { user } from "./auth.ts"
import { fiatCurrency, mobileNetwork, orders, topupProduct } from "./orders.ts"

export const savedRecipients = pgTable(
  "saved_recipients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    product: topupProduct("product").notNull(),
    network: mobileNetwork("network").notNull(),
    recipient: text("recipient").notNull(),
    variationCode: text("variation_code"),
    currency: fiatCurrency("currency").notNull(),
    defaultAmount: integer("default_amount"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("saved_recipients_user_id_idx").on(table.userId)]
)

export const payRequests = pgTable(
  "pay_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    creatorUserId: text("creator_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    requesterName: text("requester_name").notNull(),
    note: text("note"),
    product: topupProduct("product").notNull(),
    network: mobileNetwork("network").notNull(),
    recipient: text("recipient").notNull(),
    variationCode: text("variation_code"),
    currency: fiatCurrency("currency").notNull(),
    amount: integer("amount").notNull(),
    latestOrderId: uuid("latest_order_id").references(() => orders.id, {
      onDelete: "set null",
    }),
    fulfilledAt: timestamp("fulfilled_at", {
      withTimezone: true,
      mode: "date",
    }),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("pay_requests_creator_user_id_idx").on(table.creatorUserId)]
)

export type SavedRecipientRow = typeof savedRecipients.$inferSelect
export type PayRequestRow = typeof payRequests.$inferSelect
