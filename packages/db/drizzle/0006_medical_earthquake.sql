CREATE TYPE "public"."fiat_currency" AS ENUM('NGN', 'GHS', 'KES', 'GBP', 'EUR', 'USD');--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "currency" "fiat_currency" NOT NULL DEFAULT 'NGN';--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "amount" integer NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "fee" integer NOT NULL DEFAULT 0;--> statement-breakpoint
UPDATE "orders" SET "amount" = "amount_ngn", "fee" = "fee_ngn";--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "currency" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "amount" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "fee" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "pay_requests" ADD COLUMN "currency" "fiat_currency" NOT NULL DEFAULT 'NGN';--> statement-breakpoint
ALTER TABLE "pay_requests" ADD COLUMN "amount" integer NOT NULL DEFAULT 0;--> statement-breakpoint
UPDATE "pay_requests" SET "amount" = "amount_ngn";--> statement-breakpoint
ALTER TABLE "pay_requests" DROP COLUMN "amount_ngn";--> statement-breakpoint
ALTER TABLE "pay_requests" ALTER COLUMN "currency" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "pay_requests" ALTER COLUMN "amount" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "saved_recipients" ADD COLUMN "currency" "fiat_currency" NOT NULL DEFAULT 'NGN';--> statement-breakpoint
ALTER TABLE "saved_recipients" ADD COLUMN "default_amount" integer;--> statement-breakpoint
UPDATE "saved_recipients" SET "default_amount" = "default_amount_ngn";--> statement-breakpoint
ALTER TABLE "saved_recipients" DROP COLUMN "default_amount_ngn";--> statement-breakpoint
ALTER TABLE "saved_recipients" ALTER COLUMN "currency" DROP DEFAULT;