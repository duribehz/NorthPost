import { sql } from "drizzle-orm";
import { bigint, check, index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { branches } from "./branches.js";
import { users } from "./users.js";

export const orderStatus = pgEnum("order_status", ["captured", "in_preparation", "delivered"]);
export const orderPaymentStatus = pgEnum("order_payment_status", [
  "no_advance",
  "pending_balance",
  "paid",
]);

export const orders = pgTable(
  "orders",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    // Who the order is for; only the name is required.
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone"),
    customerEmail: text("customer_email"),
    customerAddress: text("customer_address"),
    notes: text(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id),
    status: orderStatus().notNull().default("captured"),
    paymentStatus: orderPaymentStatus("payment_status").notNull().default("no_advance"),
    // Money in integer cents: total = subtotal - discount.
    subtotal: bigint({ mode: "number" }).notNull(),
    discount: bigint({ mode: "number" }).notNull().default(0),
    total: bigint({ mode: "number" }).notNull(),
    takenBy: uuid("taken_by")
      .notNull()
      .references(() => users.id),
    deliveredBy: uuid("delivered_by").references(() => users.id),
    deliveryDate: timestamp("delivery_date", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("orders_branch_id_idx").on(table.branchId),
    index("orders_status_idx").on(table.status),
    index("orders_delivery_date_idx").on(table.deliveryDate),
    check(
      "orders_amounts_check",
      sql`${table.subtotal} >= 0 and ${table.discount} >= 0 and ${table.discount} <= ${table.subtotal} and ${table.total} = ${table.subtotal} - ${table.discount}`,
    ),
    check(
      "orders_delivered_by_check",
      sql`(${table.status} = 'delivered') = (${table.deliveredBy} is not null)`,
    ),
  ],
);
