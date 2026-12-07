CREATE TYPE "public"."fiber_invoice_status" AS ENUM('Open', 'Received', 'Paid', 'Cancelled', 'Expired');--> statement-breakpoint
CREATE TYPE "public"."hash_algorithm" AS ENUM('ckb_hash', 'sha256');--> statement-breakpoint
CREATE TYPE "public"."mobile_network" AS ENUM('mtn', 'airtel', 'glo', 'etisalat');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('creating_invoice', 'awaiting_payment', 'purchasing', 'settling', 'delivered', 'refunding', 'refunded', 'expired');--> statement-breakpoint
CREATE TYPE "public"."provider_status" AS ENUM('waiting', 'purchasing', 'pending', 'delivered', 'failed');--> statement-breakpoint
CREATE TYPE "public"."topup_product" AS ENUM('airtime', 'data');--> statement-breakpoint
CREATE TYPE "public"."topup_provider" AS ENUM('vtpass', 'mock');--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"capability_token_hash" "bytea" NOT NULL,
	"status" "order_status" DEFAULT 'creating_invoice' NOT NULL,
	"product" "topup_product" NOT NULL,
	"network" "mobile_network" NOT NULL,
	"recipient" text NOT NULL,
	"variation_code" text,
	"amount_ngn" integer NOT NULL,
	"fee_ngn" integer NOT NULL,
	"spread" double precision NOT NULL,
	"ngn_per_ckb" double precision NOT NULL,
	"amount_shannons" bigint NOT NULL,
	"price_tick_id" uuid NOT NULL,
	"quoted_at" timestamp with time zone NOT NULL,
	"quote_expires_at" timestamp with time zone NOT NULL,
	"payment_hash" text,
	"hash_algorithm" "hash_algorithm" DEFAULT 'ckb_hash' NOT NULL,
	"preimage_ciphertext" "bytea",
	"preimage_nonce" "bytea",
	"preimage_tag" "bytea",
	"revealed_preimage" text,
	"invoice_address" text,
	"fiber_status" "fiber_invoice_status",
	"invoice_claimed_at" timestamp with time zone,
	"received_at" timestamp with time zone,
	"hold_deadline_at" timestamp with time zone,
	"provider" "topup_provider" NOT NULL,
	"request_id" text,
	"provider_status" "provider_status" DEFAULT 'waiting' NOT NULL,
	"provider_ref" text,
	"provider_token" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "price_ticks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"coingecko_usd" double precision NOT NULL,
	"coingecko_ngn" double precision NOT NULL,
	"binance_ckb_usdt" double precision NOT NULL,
	"implied_binance_ngn" double precision NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_price_tick_id_price_ticks_id_fk" FOREIGN KEY ("price_tick_id") REFERENCES "public"."price_ticks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "orders_capability_token_hash_idx" ON "orders" USING btree ("capability_token_hash");--> statement-breakpoint
CREATE INDEX "orders_status_created_at_idx" ON "orders" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "orders_quote_expires_at_idx" ON "orders" USING btree ("quote_expires_at");--> statement-breakpoint
CREATE INDEX "orders_hold_deadline_at_idx" ON "orders" USING btree ("hold_deadline_at");--> statement-breakpoint
CREATE INDEX "price_ticks_fetched_at_idx" ON "price_ticks" USING btree ("fetched_at");