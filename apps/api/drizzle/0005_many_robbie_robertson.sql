-- Adds "no_advance" by recreating the type: a value added with ADD VALUE can't be used in the
-- same transaction, and existing orders without payments have to move to it.--> statement-breakpoint
ALTER TYPE "public"."order_payment_status" RENAME TO "order_payment_status_old";--> statement-breakpoint
CREATE TYPE "public"."order_payment_status" AS ENUM('no_advance', 'pending_balance', 'paid');--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "payment_status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "payment_status" SET DATA TYPE "public"."order_payment_status" USING "payment_status"::text::"public"."order_payment_status";--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "payment_status" SET DEFAULT 'no_advance';--> statement-breakpoint
DROP TYPE "public"."order_payment_status_old";--> statement-breakpoint
UPDATE "orders" SET "payment_status" = 'no_advance' WHERE "payment_status" = 'pending_balance' AND NOT EXISTS (SELECT 1 FROM "payments" WHERE "payments"."order_id" = "orders"."id");
