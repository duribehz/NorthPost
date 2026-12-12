import { and, asc, eq, isNull, ne } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { isPgError, PG_FOREIGN_KEY_VIOLATION } from "@/infrastructure/database/pg-error.js";
import { authSessions } from "@/infrastructure/database/schema/auth-sessions.js";
import { users } from "@/infrastructure/database/schema/users.js";
import type { NewUser, UserChanges } from "../entities/user.js";
import type { DeleteUserOutcome, UserRepo } from "../interfaces/user-repo.js";

/** The columns a user is answered with: never the password hash. */
const profile = {
  id: users.id,
  firstName: users.firstName,
  lastName: users.lastName,
  userName: users.userName,
  role: users.role,
  createdAt: users.createdAt,
};

export class DrizzleUserRepo implements UserRepo {
  constructor(private readonly conn: Executor) {}

  findAll() {
    return this.conn
      .select(profile)
      .from(users)
      .orderBy(asc(users.lastName), asc(users.firstName), asc(users.userName));
  }

  async findById(id: string) {
    const [user] = await this.conn.select(profile).from(users).where(eq(users.id, id));
    return user;
  }

  async insert(user: NewUser) {
    const [created] = await this.conn
      .insert(users)
      .values(user)
      .onConflictDoNothing({ target: users.userName })
      .returning(profile);
    return created;
  }

  async userNameTaken(userName: string, exceptId: string) {
    const [match] = await this.conn
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.userName, userName), ne(users.id, exceptId)));
    return Boolean(match);
  }

  async update(id: string, changes: UserChanges) {
    const [updated] = await this.conn
      .update(users)
      .set(changes)
      .where(eq(users.id, id))
      .returning(profile);
    return updated;
  }

  async delete(id: string): Promise<DeleteUserOutcome> {
    try {
      const [deleted] = await this.conn.delete(users).where(eq(users.id, id)).returning(profile);
      return deleted ? { status: "deleted", user: deleted } : { status: "not_found" };
    } catch (error) {
      if (isPgError(error, PG_FOREIGN_KEY_VIOLATION)) return { status: "in_use" };
      throw error;
    }
  }

  async revokeSessions(userId: string, exceptSessionId?: string) {
    await this.conn
      .update(authSessions)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(authSessions.userId, userId),
          isNull(authSessions.revokedAt),
          exceptSessionId ? ne(authSessions.id, exceptSessionId) : undefined,
        ),
      );
  }
}
