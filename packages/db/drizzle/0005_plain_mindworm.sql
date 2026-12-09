ALTER TYPE "public"."mobile_network" ADD VALUE 'nigeria-esim';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'africa-esim';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'global-esim';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'europe-esim';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'apple';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'amazon';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'steam';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'playstation';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'netflix';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'spotify';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'google-play';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'uber';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'jumia';--> statement-breakpoint
ALTER TYPE "public"."mobile_network" ADD VALUE 'shoprite';--> statement-breakpoint
ALTER TYPE "public"."topup_product" ADD VALUE 'esim' BEFORE 'electricity';--> statement-breakpoint
ALTER TYPE "public"."topup_product" ADD VALUE 'gift-card' BEFORE 'electricity';