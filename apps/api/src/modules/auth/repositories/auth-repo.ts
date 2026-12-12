import { and, eq, gt, isNull } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { authSessions } from "@/infrastructure/database/schema/auth-sessions.js";
import { users } from "@/infrastructure/database/schema/users.js";
import type { AuthRepo, NewSession } from "../interfaces/auth-repo.js";

export class DrizzleAuthRepo implements AuthRepo {
  constructor(private readonly conn: Executor) {}

  async findCredentials(userName: string) {
    const [credentials] = await this.conn
      .select({ userId: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.userName, userName));
    return credentials;
  }

  async createSession(session: NewSession) {
    await this.conn.insert(authSessions).values({
      userId: session.userId,
      sessionTokenHash: session.tokenHash,
      expiresAt: session.expiresAt,
      persistent: session.persistent,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
    });
  }

  async findLiveSession(tokenHash: string, now: Date) {
    const [session] = await this.conn
      .select({
        sessionId: authSessions.id,
        userId: users.id,
        userName: users.userName,
        role: users.role,
        expiresAt: authSessions.expiresAt,
        lastUsedAt: authSessions.lastUsedAt,
        persistent: authSessions.persistent,
      })
      .from(authSessions)
      .innerJoin(users, eq(authSessions.userId, users.id))
      .where(
        and(
          eq(authSessions.sessionTokenHash, tokenHash),
          isNull(authSessions.revokedAt),
          gt(authSessions.expiresAt, now),
        ),
      );
    return session;
  }

  async touchSession(sessionId: string, now: Date, renewedExpiresAt?: Date) {
    await this.conn
      .update(authSessions)
      .set(
        renewedExpiresAt ? { lastUsedAt: now, expiresAt: renewedExpiresAt } : { lastUsedAt: now },
      )
      .where(and(eq(authSessions.id, sessionId), isNull(authSessions.revokedAt)));
  }

  async revokeSession(tokenHash: string, now: Date) {
    await this.conn
      .update(authSessions)
      .set({ revokedAt: now })
      .where(and(eq(authSessions.sessionTokenHash, tokenHash), isNull(authSessions.revokedAt)));
  }

  async findProfile(userId: string) {
    const [user] = await this.conn
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        userName: users.userName,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, userId));
    return user;
  }
}
