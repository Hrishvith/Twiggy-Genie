ALTER TABLE "cart_items" ADD COLUMN "added_by" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "carts" ADD COLUMN "share_code_hash" text;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_share_code_hash_unique" UNIQUE("share_code_hash");