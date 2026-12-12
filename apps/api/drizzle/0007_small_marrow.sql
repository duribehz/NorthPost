ALTER TABLE "order_items" DROP CONSTRAINT "order_items_amounts_check";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "customer_address";--> statement-breakpoint
-- Las cantidades pasan a milésimas de kilo (1000 = 1 kg); el total de cada línea no cambia.
UPDATE "order_items" SET "quantity" = "quantity" * 1000;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_amounts_check" CHECK ("order_items"."quantity" > 0 and "order_items"."unit_price" >= 0 and "order_items"."total" = round("order_items"."quantity"::numeric * "order_items"."unit_price" / 1000));