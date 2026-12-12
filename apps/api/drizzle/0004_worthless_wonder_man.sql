-- Orders taken before customers were recorded get a placeholder name.--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "customer_name" text DEFAULT 'Sin nombre' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "customer_name" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "customer_phone" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "customer_email" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "customer_address" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "notes" text;