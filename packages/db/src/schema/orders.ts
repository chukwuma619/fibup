import { FIBER_HASH_ALGORITHMS, FIBER_INVOICE_STATUSES } from "@workspace/fiber"
import {
  FIAT_CURRENCIES,
  NETWORKS,
  PRODUCTS,
  PROVIDER_NAMES,
} from "@workspace/providers"
import type { TopupStatus } from "@workspace/providers"
import { sql } from "drizzle-orm"
import {
  bigint,
  doublePrecision,
  index,
  integer,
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

export const mobileNetwork = pgEnum("mobile_network", NETWORKS)

export const topupProvider = pgEnum("topup_provider", PROVIDER_NAMES)

export const providerStatus = pgEnum("provider_status", PROVIDER_STATUSES)

export const hashAlgorithm = pgEnum("hash_algorithm", FIBER_HASH_ALGORITHMS)

export const priceTicks = pgTable(
  "price_ticks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    coingeckoUsd: doublePrecision("coingecko_usd").notNull(),
    coingeckoNgn: doublePrecision("coingecko_ngn").notNull(),
    coingeckoGhs: doublePrecision("coingecko_ghs").notNull(),
    coingeckoKes: doublePrecision("coingecko_kes").notNull(),
    coingeckoGbp: doublePrecision("coingecko_gbp").notNull(),
    coingeckoEur: doublePrecision("coingecko_eur").notNull(),
    binanceCkbUsdt: doublePrecision("binance_ckb_usdt").notNull(),
    impliedBinanceNgn: doublePrecision("implied_binance_ngn").notNull(),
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
    payRequestId: uuid("pay_request_id"),
    deliverAt: timestamp("deliver_at", { withTimezone: true, mode: "date" }),
    status: orderStatus("status").notNull().default("creating_invoice"),
    asset: fiberAsset("asset").notNull().default("CKB"),
    product: topupProduct("product").notNull(),
    network: mobileNetwork("network").notNull(),
    recipient: text("recipient").notNull(),
    variationCode: text("variation_code"),
    currency: fiatCurrency("currency").notNull(),
    amount: integer("amount").notNull(),
    fee: integer("fee").notNull(),
    amountNgn: integer("amount_ngn").notNull(),
    feeNgn: integer("fee_ngn").notNull(),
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
    preimageCiphertext: bytea("preimage_ciphertext"),
    preimageNonce: bytea("preimage_nonce"),
    preimageTag: bytea("preimage_tag"),
    revealedPreimage: text("revealed_preimage"),
    invoiceAddress: text("invoice_address"),
    fiberStatus: fiberInvoiceStatus("fiber_status"),
    invoiceClaimedAt: timestamp("invoice_claimed_at", {
      withTimezone: true,
      mode: "date",
    }),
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
    index("orders_user_id_idx").on(table.userId),
    index("orders_pay_request_id_idx").on(table.payRequestId),
    index("orders_demo_pay_status_idx").on(table.demoPayStatus),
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
  ]
)

export type PriceTickRow = typeof priceTicks.$inferSelect
export type NodeLiquidityRow = typeof nodeLiquidity.$inferSelect
export type OrderRow = typeof orders.$inferSelect
export type OrderPatch = Partial<typeof orders.$inferInsert>

export type FiberAsset = (typeof FIBER_ASSETS)[number]
export type DemoPayStatus = (typeof DEMO_PAY_STATUSES)[number]
export type OrderStatus = (typeof ORDER_STATUSES)[number]
export type ProviderStatus = (typeof PROVIDER_STATUSES)[number]

type _TopupStatusIsStored = TopupStatus extends ProviderStatus ? true : never
const _topupStatusIsStored: _TopupStatusIsStored = true
void _topupStatusIsStored
