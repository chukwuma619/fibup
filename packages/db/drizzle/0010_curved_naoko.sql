DROP INDEX "orders_user_id_idx";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "amount";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "fee";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "amount_ngn";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "fee_ngn";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "preimage_ciphertext";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "preimage_nonce";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "preimage_tag";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "invoice_claimed_at";--> statement-breakpoint
ALTER TABLE "pay_requests" DROP COLUMN "amount";--> statement-breakpoint
ALTER TABLE "price_ticks" DROP COLUMN "coingecko_ngn";--> statement-breakpoint
ALTER TABLE "price_ticks" DROP COLUMN "coingecko_ghs";--> statement-breakpoint
ALTER TABLE "price_ticks" DROP COLUMN "coingecko_kes";--> statement-breakpoint
ALTER TABLE "price_ticks" DROP COLUMN "coingecko_gbp";--> statement-breakpoint
ALTER TABLE "price_ticks" DROP COLUMN "coingecko_eur";--> statement-breakpoint
ALTER TABLE "price_ticks" DROP COLUMN "implied_binance_ngn";--> statement-breakpoint
ALTER TABLE "saved_recipients" DROP COLUMN "default_amount";--> statement-breakpoint
DROP TYPE "public"."mobile_network";