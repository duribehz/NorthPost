import { sql } from "drizzle-orm";
import { bigint, check, integer, pgTable, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { items } from "./items.js";
import { orders } from "./orders.js";

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    // Kilos in thousandths (2500 = 2.5 kg), so fractions stay exact.
    quantity: integer().notNull(),
    // Item price in cents when the order was taken, so later price changes don't alter it.
    unitPrice: bigint("unit_price", { mode: "number" }).notNull(),
    total: bigint({ mode: "number" }).notNull(),
  },
  (table) => [
    uniqueIndex("order_items_order_item_unique").on(table.orderId, table.itemId),
    check(
      "order_items_amounts_check",
      sql`${table.quantity} > 0 and ${table.unitPrice} >= 0 and ${table.total} = round(${table.quantity}::numeric * ${table.unitPrice} / 1000)`,
    ),
  ],
);
