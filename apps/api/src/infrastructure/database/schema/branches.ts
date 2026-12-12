import { sql } from "drizzle-orm";
import { pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const branches = pgTable(
  "branches",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    name: text().notNull(),
  },
  (table) => [uniqueIndex("branches_name_unique").on(table.name)],
);
