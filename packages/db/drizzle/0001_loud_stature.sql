CREATE TYPE "public"."fiber_asset" AS ENUM('CKB', 'RUSD');--> statement-breakpoint
CREATE TABLE "node_liquidity" (
	"asset" "fiber_asset" PRIMARY KEY NOT NULL,
	"max_inbound_shannons" bigint NOT NULL,
	"total_inbound_shannons" bigint NOT NULL,
	"total_outbound_shannons" bigint NOT NULL,
	"ready_channels" integer NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "asset" "fiber_asset" DEFAULT 'CKB' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "next_check_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "attempt_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "last_error" text;--> statement-breakpoint
CREATE UNIQUE INDEX "orders_payment_hash_idx" ON "orders" USING btree ("payment_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_request_id_idx" ON "orders" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "orders_status_next_check_at_idx" ON "orders" USING btree ("status","next_check_at");