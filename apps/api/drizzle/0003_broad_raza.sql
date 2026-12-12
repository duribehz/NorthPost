CREATE TYPE "public"."user_role" AS ENUM('super_admin', 'admin', 'seller');--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" "user_role" DEFAULT 'seller' NOT NULL;--> statement-breakpoint
-- Before roles everyone could do everything: they keep that as admins, and the oldest user becomes the super admin.--> statement-breakpoint
UPDATE "users" SET "role" = 'admin';--> statement-breakpoint
UPDATE "users" SET "role" = 'super_admin' WHERE "id" = (SELECT "id" FROM "users" ORDER BY "created_at", "id" LIMIT 1);--> statement-breakpoint
CREATE UNIQUE INDEX "users_single_super_admin" ON "users" USING btree ("role") WHERE "users"."role" = 'super_admin';