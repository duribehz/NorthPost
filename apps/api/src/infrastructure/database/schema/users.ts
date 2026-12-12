import { sql } from "drizzle-orm";
import { pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/**
 * super_admin: the first user, made when the server starts; nobody can edit or delete them.
 * admin: can do everything. seller: works only with orders.
 */
export const userRole = pgEnum("user_role", ["super_admin", "admin", "seller"]);

export const users = pgTable(
  "users",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    userName: text("user_name").notNull(),
    passwordHash: text("password").notNull(),
    role: userRole().notNull().default("seller"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("users_user_name_unique").on(table.userName),
    // There can be only one super admin.
    uniqueIndex("users_single_super_admin")
      .on(table.role)
      .where(sql`${table.role} = 'super_admin'`),
  ],
);
