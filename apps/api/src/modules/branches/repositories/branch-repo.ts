import { and, asc, eq, ne } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { isPgError, PG_FOREIGN_KEY_VIOLATION } from "@/infrastructure/database/pg-error.js";
import { branches } from "@/infrastructure/database/schema/branches.js";
import type { NewBranch } from "../entities/branch.js";
import type { BranchRepo, DeleteBranchOutcome } from "../interfaces/branch-repo.js";

export class DrizzleBranchRepo implements BranchRepo {
  constructor(private readonly conn: Executor) {}

  findAll() {
    return this.conn.select().from(branches).orderBy(asc(branches.name));
  }

  async findById(id: string) {
    const [branch] = await this.conn.select().from(branches).where(eq(branches.id, id));
    return branch;
  }

  async insert(branch: NewBranch) {
    const [created] = await this.conn
      .insert(branches)
      .values(branch)
      .onConflictDoNothing({ target: branches.name })
      .returning();
    return created;
  }

  async nameTaken(name: string, exceptId: string) {
    const [match] = await this.conn
      .select({ id: branches.id })
      .from(branches)
      .where(and(eq(branches.name, name), ne(branches.id, exceptId)));
    return Boolean(match);
  }

  async update(id: string, changes: NewBranch) {
    const [updated] = await this.conn
      .update(branches)
      .set(changes)
      .where(eq(branches.id, id))
      .returning();
    return updated;
  }

  async delete(id: string): Promise<DeleteBranchOutcome> {
    try {
      const [deleted] = await this.conn.delete(branches).where(eq(branches.id, id)).returning();
      return deleted ? { status: "deleted", branch: deleted } : { status: "not_found" };
    } catch (error) {
      if (isPgError(error, PG_FOREIGN_KEY_VIOLATION)) return { status: "in_use" };
      throw error;
    }
  }
}
