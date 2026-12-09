ALTER TABLE "orders" ALTER COLUMN "provider" SET DATA TYPE text;--> statement-breakpoint
UPDATE "orders" SET "provider" = 'mock' WHERE "provider" <> 'mock';--> statement-breakpoint
DROP TYPE "public"."topup_provider";--> statement-breakpoint
CREATE TYPE "public"."topup_provider" AS ENUM('mock');--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "provider" SET DATA TYPE "public"."topup_provider" USING "provider"::"public"."topup_provider";