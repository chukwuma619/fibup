CREATE TABLE "order_secrets" (
	"order_id" uuid PRIMARY KEY NOT NULL,
	"preimage_ciphertext" "bytea",
	"preimage_nonce" "bytea",
	"preimage_tag" "bytea",
	"invoice_claimed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "network" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "pay_requests" ALTER COLUMN "network" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "saved_recipients" ALTER COLUMN "network" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "amount_minor" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "fee_minor" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "amount_usd_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "price_ticks" ADD COLUMN "rates" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "pay_requests" ADD COLUMN "amount_minor" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "saved_recipients" ADD COLUMN "default_amount_minor" integer;--> statement-breakpoint
INSERT INTO "order_secrets" ("order_id", "preimage_ciphertext", "preimage_nonce", "preimage_tag", "invoice_claimed_at")
SELECT "id", "preimage_ciphertext", "preimage_nonce", "preimage_tag", "invoice_claimed_at"
FROM "orders"
WHERE "preimage_ciphertext" IS NOT NULL
   OR "preimage_nonce" IS NOT NULL
   OR "preimage_tag" IS NOT NULL
   OR "invoice_claimed_at" IS NOT NULL;--> statement-breakpoint
UPDATE "price_ticks"
SET "rates" = jsonb_build_object(
	'USD', "coingecko_usd",
	'NGN', "coingecko_ngn",
	'GHS', "coingecko_ghs",
	'KES', "coingecko_kes",
	'GBP', "coingecko_gbp",
	'EUR', "coingecko_eur"
);--> statement-breakpoint
UPDATE "orders" o
SET
	"amount_minor" = o."amount" * 100,
	"fee_minor" = o."fee" * 100,
	"amount_usd_cents" = CASE
		WHEN o."currency" = 'USD' THEN o."amount" * 100
		ELSE GREATEST(1, ROUND((o."amount" * 100)::double precision * (t."coingecko_usd" / o."fiat_per_ckb"))::integer)
	END
FROM "price_ticks" t
WHERE o."price_tick_id" = t."id";--> statement-breakpoint
UPDATE "pay_requests" SET "amount_minor" = "amount" * 100;--> statement-breakpoint
UPDATE "saved_recipients" SET "default_amount_minor" = CASE WHEN "default_amount" IS NOT NULL THEN "default_amount" * 100 ELSE NULL END;--> statement-breakpoint
DELETE FROM "saved_recipients" a
USING "saved_recipients" b
WHERE a."user_id" = b."user_id"
  AND a."product" = b."product"
  AND a."network" = b."network"
  AND a."recipient" = b."recipient"
  AND (a."updated_at" < b."updated_at" OR (a."updated_at" = b."updated_at" AND a."id" < b."id"));--> statement-breakpoint
UPDATE "orders" o
SET "pay_request_id" = NULL
WHERE o."pay_request_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "pay_requests" p WHERE p."id" = o."pay_request_id");--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "amount_minor" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "fee_minor" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "amount_usd_cents" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "price_ticks" ALTER COLUMN "rates" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "pay_requests" ALTER COLUMN "amount_minor" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "order_secrets" ADD CONSTRAINT "order_secrets_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_pay_request_id_pay_requests_id_fk" FOREIGN KEY ("pay_request_id") REFERENCES "public"."pay_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_user_status_idx" ON "orders" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "orders_user_created_at_idx" ON "orders" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "orders_recipient_status_idx" ON "orders" USING btree ("recipient","status");--> statement-breakpoint
CREATE INDEX "orders_demo_pay_requested_at_idx" ON "orders" USING btree ("demo_pay_status","demo_pay_requested_at");--> statement-breakpoint
CREATE INDEX "pay_requests_latest_order_id_idx" ON "pay_requests" USING btree ("latest_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "saved_recipients_user_target_uniq" ON "saved_recipients" USING btree ("user_id","product","network","recipient");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_amount_minor_pos" CHECK ("orders"."amount_minor" > 0);--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_fee_minor_nonneg" CHECK ("orders"."fee_minor" >= 0);--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_amount_usd_cents_pos" CHECK ("orders"."amount_usd_cents" > 0);--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_amount_shannons_pos" CHECK ("orders"."amount_shannons" > 0);--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_fiat_per_ckb_pos" CHECK ("orders"."fiat_per_ckb" > 0);--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_spread_bounds" CHECK ("orders"."spread" >= 0 AND "orders"."spread" < 1);--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_quote_window" CHECK ("orders"."quote_expires_at" > "orders"."quoted_at");--> statement-breakpoint
ALTER TABLE "pay_requests" ADD CONSTRAINT "pay_requests_amount_minor_pos" CHECK ("pay_requests"."amount_minor" > 0);--> statement-breakpoint
ALTER TABLE "saved_recipients" ADD CONSTRAINT "saved_recipients_default_amount_minor_pos" CHECK ("saved_recipients"."default_amount_minor" IS NULL OR "saved_recipients"."default_amount_minor" > 0);
