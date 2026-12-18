import { FIBER_HASH_ALGORITHMS, FIBER_INVOICE_STATUSES } from "@workspace/fiber"
import type { LiveRates } from "@workspace/pricing"
import { FIAT_CURRENCIES, PRODUCTS, PROVIDER_NAMES } from "@workspace/providers"
import type { TopupStatus } from "@workspace/providers"
import { sql } from "drizzle-orm"
import {
  type AnyPgColumn,
  bigint,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"

import { OPEN_HOLD_STATUSES } from "../limits.ts"
import { bytea } from "../mappers.ts"
import { user } from "./auth.ts"

const openHoldStatusSql = sql.raw(
  OPEN_HOLD_STATUSES.map((status) => `'${status}'`).join(", ")
)

export const ORDER_STATUSES = [
  "creating_invoice",
  "awaiting_payment",
  "purchasing",
  "settling",
  "delivered",
  "refunding",
  "refunded",
  "expired",
  "reconciling",
] as const

/** Dual-track fulfillment column. `pending` means a simulated vend is not done yet. */
export const PROVIDER_STATUSES = [
  "waiting",
  "purchasing",
  "pending",
  "delivered",
  "failed",
] as const

export const FIBER_ASSETS = ["CKB", "RUSD"] as const

export const DEMO_PAY_STATUSES = [
  "none",
  "requested",
  "sent",
  "failed",
] as const

export const orderStatus = pgEnum("order_status", ORDER_STATUSES)

export const fiberInvoiceStatus = pgEnum(
  "fiber_invoice_status",
  FIBER_INVOICE_STATUSES
)

export const fiberAsset = pgEnum("fiber_asset", FIBER_ASSETS)

export const demoPayStatus = pgEnum("demo_pay_status", DEMO_PAY_STATUSES)

export const fiatCurrency = pgEnum("fiat_currency", FIAT_CURRENCIES)

export const topupProduct = pgEnum("topup_product", PRODUCTS)

export const topupProvider = pgEnum("topup_provider", PROVIDER_NAMES)

export const providerStatus = pgEnum("provider_status", PROVIDER_STATUSES)

export const hashAlgorithm = pgEnum("hash_algorithm", FIBER_HASH_ALGORITHMS)

export const priceTicks = pgTable(
  "price_ticks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    coingeckoUsd: doublePrecision("coingecko_usd").notNull(),
    binanceCkbUsdt: doublePrecision("binance_ckb_usdt").notNull(),
    rates: jsonb("rates").$type<LiveRates>().notNull(),
    fetchedAt: timestamp("fetched_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("price_ticks_fetched_at_idx").on(table.fetchedAt)]
)

export const nodeLiquidity = pgTable("node_liquidity", {
  asset: fiberAsset("asset").primaryKey(),
  maxInboundShannons: bigint("max_inbound_shannons", {
    mode: "bigint",
  }).notNull(),
  totalInboundShannons: bigint("total_inbound_shannons", {
    mode: "bigint",
  }).notNull(),
  totalOutboundShannons: bigint("total_outbound_shannons", {
    mode: "bigint",
  }).notNull(),
  readyChannels: integer("ready_channels").notNull(),
  checkedAt: timestamp("checked_at", {
    withTimezone: true,
    mode: "date",
  }).notNull(),
  updatedAt: timestamp("updated_at", {
    withTimezone: true,
    mode: "date",
  })
    .notNull()
    .defaultNow(),
})

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    capabilityTokenHash: bytea("capability_token_hash").notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    payRequestId: uuid("pay_request_id").references(
      (): AnyPgColumn => payRequests.id,
      { onDelete: "set null" }
    ),
    deliverAt: timestamp("deliver_at", { withTimezone: true, mode: "date" }),
    status: orderStatus("status").notNull().default("creating_invoice"),
    asset: fiberAsset("asset").notNull().default("CKB"),
    product: topupProduct("product").notNull(),
    network: text("network").notNull(),
    recipient: text("recipient").notNull(),
    variationCode: text("variation_code"),
    currency: fiatCurrency("currency").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    feeMinor: integer("fee_minor").notNull(),
    amountUsdCents: integer("amount_usd_cents").notNull(),
    spread: doublePrecision("spread").notNull(),
    fiatPerCkb: doublePrecision("fiat_per_ckb").notNull(),
    amountShannons: bigint("amount_shannons", { mode: "bigint" }).notNull(),
    priceTickId: uuid("price_tick_id")
      .notNull()
      .references(() => priceTicks.id),
    quotedAt: timestamp("quoted_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    quoteExpiresAt: timestamp("quote_expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    paymentHash: text("payment_hash"),
    hashAlgorithm: hashAlgorithm("hash_algorithm")
      .notNull()
      .default("ckb_hash"),
    revealedPreimage: text("revealed_preimage"),
    invoiceAddress: text("invoice_address"),
    fiberStatus: fiberInvoiceStatus("fiber_status"),
    receivedAt: timestamp("received_at", {
      withTimezone: true,
      mode: "date",
    }),
    holdDeadlineAt: timestamp("hold_deadline_at", {
      withTimezone: true,
      mode: "date",
    }),
    demoPayStatus: demoPayStatus("demo_pay_status").notNull().default("none"),
    demoPayRequestedAt: timestamp("demo_pay_requested_at", {
      withTimezone: true,
      mode: "date",
    }),
    demoPayError: text("demo_pay_error"),
    demoDryRunFeeShannons: bigint("demo_dry_run_fee_shannons", {
      mode: "bigint",
    }),
    demoDryRunHops: integer("demo_dry_run_hops"),
    provider: topupProvider("provider").notNull(),
    requestId: text("request_id"),
    providerStatus: providerStatus("provider_status")
      .notNull()
      .default("waiting"),
    providerRef: text("provider_ref"),
    providerToken: text("provider_token"),
    nextCheckAt: timestamp("next_check_at", {
      withTimezone: true,
      mode: "date",
    }),
    attemptCount: integer("attempt_count").notNull().default(0),
    lastError: text("last_error"),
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
  (table) => [
    uniqueIndex("orders_capability_token_hash_idx").on(
      table.capabilityTokenHash
    ),
    uniqueIndex("orders_payment_hash_idx").on(table.paymentHash),
    uniqueIndex("orders_request_id_idx").on(table.requestId),
    index("orders_user_status_idx").on(table.userId, table.status),
    index("orders_user_created_at_idx").on(table.userId, table.createdAt),
    index("orders_recipient_status_idx").on(table.recipient, table.status),
    index("orders_pay_request_id_idx").on(table.payRequestId),
    index("orders_demo_pay_status_idx").on(table.demoPayStatus),
    index("orders_demo_pay_requested_at_idx").on(
      table.demoPayStatus,
      table.demoPayRequestedAt
    ),
    index("orders_status_created_at_idx").on(table.status, table.createdAt),
    index("orders_status_next_check_at_idx").on(
      table.status,
      table.nextCheckAt
    ),
    index("orders_quote_expires_at_idx").on(table.quoteExpiresAt),
    index("orders_hold_deadline_at_idx").on(table.holdDeadlineAt),
    index("orders_open_hold_recipient_idx")
      .on(table.recipient)
      .where(sql`${table.status} in (${openHoldStatusSql})`),
    index("orders_open_hold_user_id_idx")
      .on(table.userId)
      .where(sql`${table.status} in (${openHoldStatusSql})`),
    check("orders_amount_minor_pos", sql`${table.amountMinor} > 0`),
    check("orders_fee_minor_nonneg", sql`${table.feeMinor} >= 0`),
    check("orders_amount_usd_cents_pos", sql`${table.amountUsdCents} > 0`),
    check("orders_amount_shannons_pos", sql`${table.amountShannons} > 0`),
    check("orders_fiat_per_ckb_pos", sql`${table.fiatPerCkb} > 0`),
    check(
      "orders_spread_bounds",
      sql`${table.spread} >= 0 AND ${table.spread} < 1`
    ),
    check(
      "orders_quote_window",
      sql`${table.quoteExpiresAt} > ${table.quotedAt}`
    ),
  ]
)

/** Worker-only secrets and invoice claim locks, isolated from the web role. */
export const orderSecrets = pgTable("order_secrets", {
  orderId: uuid("order_id")
    .primaryKey()
    .references(() => orders.id, { onDelete: "cascade" }),
  preimageCiphertext: bytea("preimage_ciphertext"),
  preimageNonce: bytea("preimage_nonce"),
  preimageTag: bytea("preimage_tag"),
  invoiceClaimedAt: timestamp("invoice_claimed_at", {
    withTimezone: true,
    mode: "date",
  }),
})

export const savedRecipients = pgTable(
  "saved_recipients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    product: topupProduct("product").notNull(),
    network: text("network").notNull(),
    recipient: text("recipient").notNull(),
    variationCode: text("variation_code"),
    currency: fiatCurrency("currency").notNull(),
    defaultAmountMinor: integer("default_amount_minor"),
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
  (table) => [
    index("saved_recipients_user_id_idx").on(table.userId),
    uniqueIndex("saved_recipients_user_target_uniq").on(
      table.userId,
      table.product,
      table.network,
      table.recipient
    ),
    check(
      "saved_recipients_default_amount_minor_pos",
      sql`${table.defaultAmountMinor} IS NULL OR ${table.defaultAmountMinor} > 0`
    ),
  ]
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
    network: text("network").notNull(),
    recipient: text("recipient").notNull(),
    variationCode: text("variation_code"),
    currency: fiatCurrency("currency").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    latestOrderId: uuid("latest_order_id").references(
      (): AnyPgColumn => orders.id,
      { onDelete: "set null" }
    ),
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
  (table) => [
    index("pay_requests_creator_user_id_idx").on(table.creatorUserId),
    index("pay_requests_latest_order_id_idx").on(table.latestOrderId),
    check("pay_requests_amount_minor_pos", sql`${table.amountMinor} > 0`),
  ]
)

export type PriceTickRow = typeof priceTicks.$inferSelect
export type NodeLiquidityRow = typeof nodeLiquidity.$inferSelect
export type OrderRow = typeof orders.$inferSelect
export type OrderSecretRow = typeof orderSecrets.$inferSelect
export type OrderPatch = Partial<typeof orders.$inferInsert>
export type SavedRecipientRow = typeof savedRecipients.$inferSelect
export type PayRequestRow = typeof payRequests.$inferSelect

export type FiberAsset = (typeof FIBER_ASSETS)[number]
export type DemoPayStatus = (typeof DEMO_PAY_STATUSES)[number]
export type OrderStatus = (typeof ORDER_STATUSES)[number]
export type ProviderStatus = (typeof PROVIDER_STATUSES)[number]

type _TopupStatusIsStored = TopupStatus extends ProviderStatus ? true : never
const _topupStatusIsStored: _TopupStatusIsStored = true
void _topupStatusIsStored
