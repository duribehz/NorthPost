import { and, asc, eq, ne } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { isPgError, PG_FOREIGN_KEY_VIOLATION } from "@/infrastructure/database/pg-error.js";
import { items } from "@/infrastructure/database/schema/items.js";
import type { NewItem } from "../entities/item.js";
import type { DeleteItemOutcome, ItemRepo } from "../interfaces/item-repo.js";

export class DrizzleItemRepo implements ItemRepo {
  constructor(private readonly conn: Executor) {}

  findAll() {
    return this.conn.select().from(items).orderBy(asc(items.name));
  }

  async findById(id: string) {
    const [item] = await this.conn.select().from(items).where(eq(items.id, id));
    return item;
  }

  async insert(item: NewItem) {
    const [created] = await this.conn
      .insert(items)
      .values(item)
      .onConflictDoNothing({ target: items.name })
      .returning();
    return created;
  }

  async nameTaken(name: string, exceptId: string) {
    const [match] = await this.conn
      .select({ id: items.id })
      .from(items)
      .where(and(eq(items.name, name), ne(items.id, exceptId)));
    return Boolean(match);
  }

  async update(id: string, changes: NewItem) {
    const [updated] = await this.conn
      .update(items)
      .set(changes)
      .where(eq(items.id, id))
      .returning();
    return updated;
  }

  async delete(id: string): Promise<DeleteItemOutcome> {
    try {
      const [deleted] = await this.conn.delete(items).where(eq(items.id, id)).returning();
      return deleted ? { status: "deleted", item: deleted } : { status: "not_found" };
    } catch (error) {
      if (isPgError(error, PG_FOREIGN_KEY_VIOLATION)) return { status: "in_use" };
      throw error;
    }
  }
}
