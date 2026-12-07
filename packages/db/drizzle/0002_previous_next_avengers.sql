CREATE TYPE "public"."demo_pay_status" AS ENUM('none', 'requested', 'sent', 'failed');--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'ikeja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'eko-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'kano-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'portharcourt-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'jos-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'ibadan-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'kaduna-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'abuja-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'enugu-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'benin-electric';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'dstv';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'gotv';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'startimes';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'showmax';--> statement-breakpoint
ALTER TYPE "public"."topup_product" ADD VALUE 'electricity';--> statement-breakpoint
ALTER TYPE "public"."topup_product" ADD VALUE 'tv';--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passkey" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"public_key" text NOT NULL,
	"user_id" text NOT NULL,
	"credential_id" text NOT NULL,
	"counter" integer NOT NULL,
	"device_type" text NOT NULL,
	"backed_up" boolean NOT NULL,
	"transports" text,
	"created_at" timestamp with time zone,
	"aaguid" text
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"is_anonymous" boolean DEFAULT false,
	"fiber_pubkey" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pay_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"creator_user_id" text,
	"requester_name" text NOT NULL,
	"note" text,
	"product" "topup_product" NOT NULL,
	"network" "mobile_network" NOT NULL,
	"recipient" text NOT NULL,
	"variation_code" text,
	"amount_ngn" integer NOT NULL,
	"latest_order_id" uuid,
	"fulfilled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pay_requests_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "saved_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"label" text NOT NULL,
	"product" "topup_product" NOT NULL,
	"network" "mobile_network" NOT NULL,
	"recipient" text NOT NULL,
	"variation_code" text,
	"default_amount_ngn" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "pay_request_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "deliver_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "demo_pay_status" "demo_pay_status" DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "demo_pay_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "demo_pay_error" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "demo_dry_run_fee_shannons" bigint;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "demo_dry_run_hops" integer;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passkey" ADD CONSTRAINT "passkey_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_requests" ADD CONSTRAINT "pay_requests_creator_user_id_user_id_fk" FOREIGN KEY ("creator_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_requests" ADD CONSTRAINT "pay_requests_latest_order_id_orders_id_fk" FOREIGN KEY ("latest_order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_recipients" ADD CONSTRAINT "saved_recipients_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "passkey_user_id_idx" ON "passkey" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "passkey_credential_id_idx" ON "passkey" USING btree ("credential_id");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "pay_requests_creator_user_id_idx" ON "pay_requests" USING btree ("creator_user_id");--> statement-breakpoint
CREATE INDEX "saved_recipients_user_id_idx" ON "saved_recipients" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_user_id_idx" ON "orders" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "orders_pay_request_id_idx" ON "orders" USING btree ("pay_request_id");--> statement-breakpoint
CREATE INDEX "orders_demo_pay_status_idx" ON "orders" USING btree ("demo_pay_status");