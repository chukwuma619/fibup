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
import { bytea } from "./lib/utils.ts"

export const FIBER_STATUSES = [
  "Open",
  "Received",
  "Paid",
  "Cancelled",
  "Expired",
] as const

export const PRODUCTS = ["airtime", "data"] as const

export const NETWORKS = ["mtn", "airtel", "glo", "etisalat"] as const

export const TOPUP_PROVIDERS = ["vtpass", "mock"] as const

export const PROVIDER_STATUSES = [
  "waiting",
  "purchasing",
  "pending",
  "delivered",
  "failed",
] as const

export const HASH_ALGORITHMS = ["ckb_hash", "sha256"] as const

export const ORDER_STATUSES = [
  "creating_invoice",
  "awaiting_payment",
  "purchasing",
  "settling",
  "delivered",
  "refunding",
  "refunded",
  "expired",
] as const

export const orderStatus = pgEnum("order_status", ORDER_STATUSES)

export const fiberInvoiceStatus = pgEnum("fiber_invoice_status", FIBER_STATUSES)

export const topupProduct = pgEnum("topup_product", PRODUCTS)

export const mobileNetwork = pgEnum("mobile_network", NETWORKS)

export const topupProvider = pgEnum("topup_provider", TOPUP_PROVIDERS)

export const providerStatus = pgEnum("provider_status", PROVIDER_STATUSES)

export const hashAlgorithm = pgEnum("hash_algorithm", HASH_ALGORITHMS)

export const priceTicks = pgTable(
  "price_ticks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    coingeckoUsd: doublePrecision("coingecko_usd").notNull(),
    coingeckoNgn: doublePrecision("coingecko_ngn").notNull(),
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

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    capabilityTokenHash: bytea("capability_token_hash").notNull(),
    status: orderStatus("status").notNull().default("creating_invoice"),
    product: topupProduct("product").notNull(),
    network: mobileNetwork("network").notNull(),
    recipient: text("recipient").notNull(),
    variationCode: text("variation_code"),
    amountNgn: integer("amount_ngn").notNull(),
    feeNgn: integer("fee_ngn").notNull(),
    spread: doublePrecision("spread").notNull(),
    ngnPerCkb: doublePrecision("ngn_per_ckb").notNull(),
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
    provider: topupProvider("provider").notNull(),
    requestId: text("request_id"),
    providerStatus: providerStatus("provider_status")
      .notNull()
      .default("waiting"),
    providerRef: text("provider_ref"),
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
    index("orders_status_created_at_idx").on(table.status, table.createdAt),
    index("orders_quote_expires_at_idx").on(table.quoteExpiresAt),
  ]
)

export type PriceTickRow = typeof priceTicks.$inferSelect
export type OrderRow = typeof orders.$inferSelect
export type OrderPatch = Partial<typeof orders.$inferInsert>

export type OrderStatus = (typeof ORDER_STATUSES)[number]
export type TopupProvider = (typeof TOPUP_PROVIDERS)[number]
export type ProviderStatus = (typeof PROVIDER_STATUSES)[number]
