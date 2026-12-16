ALTER TYPE "public"."mobile_network" ADD VALUE 'mtn-ghana' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'telecel-ghana' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'airteltigo-ghana' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'safaricom' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'airtel-kenya' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'ee-uk' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'o2-uk' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'vodafone-uk' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'three-uk' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'orange-france' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'sfr-france' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'bouygues-france' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'free-france' BEFORE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'ecg-ghana' BEFORE 'dstv';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'kplc-kenya' BEFORE 'dstv';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'dstv-ghana' BEFORE 'nigeria-esim';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'dstv-kenya' BEFORE 'nigeria-esim';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'gotv-kenya' BEFORE 'nigeria-esim';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'sky-uk' BEFORE 'nigeria-esim';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'canal-plus' BEFORE 'nigeria-esim';--> statement-breakpoint
ALTER TABLE "price_ticks" ADD COLUMN "coingecko_ghs" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "price_ticks" ADD COLUMN "coingecko_kes" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "price_ticks" ADD COLUMN "coingecko_gbp" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "price_ticks" ADD COLUMN "coingecko_eur" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "price_ticks" SET "coingecko_ghs" = "coingecko_usd" * 12, "coingecko_kes" = "coingecko_usd" * 129, "coingecko_gbp" = "coingecko_usd" * 0.79, "coingecko_eur" = "coingecko_usd" * 0.92;--> statement-breakpoint
ALTER TABLE "price_ticks" ALTER COLUMN "coingecko_ghs" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "price_ticks" ALTER COLUMN "coingecko_kes" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "price_ticks" ALTER COLUMN "coingecko_gbp" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "price_ticks" ALTER COLUMN "coingecko_eur" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "fiat_per_ckb" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "orders" o SET "fiat_per_ckb" = CASE o."currency" WHEN 'NGN' THEN o."ngn_per_ckb" WHEN 'USD' THEN t."coingecko_usd" WHEN 'GHS' THEN t."coingecko_ghs" WHEN 'KES' THEN t."coingecko_kes" WHEN 'GBP' THEN t."coingecko_gbp" WHEN 'EUR' THEN t."coingecko_eur" ELSE o."ngn_per_ckb" END FROM "price_ticks" t WHERE o."price_tick_id" = t."id";--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "fiat_per_ckb" DROP DEFAULT;