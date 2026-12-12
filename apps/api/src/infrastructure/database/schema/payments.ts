import { sql } from "drizzle-orm";
import { bigint, check, index, pgEnum, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";

import { orders } from "./orders.js";

export const paymentMethod = pgEnum("payment_method", [
  "credit_card",
  "debit_card",
  "transfer",
  "cash",
]);

export const payments = pgTable(
  "payments",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    method: paymentMethod().notNull(),
    // Money in integer cents.
    amount: bigint({ mode: "number" }).notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("payments_order_id_idx").on(table.orderId),
    check("payments_amount_check", sql`${table.amount} > 0`),
  ],
);
