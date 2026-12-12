import type { UserProfile } from "../../users/entities/user.js";
import type { Session } from "../entities/session.js";

/** What signing in needs to know about a user. */
export type Credentials = {
  userId: string;
  passwordHash: string;
};

export type NewSession = {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  persistent: boolean;
  ipAddress: string | null;
  userAgent: string | null;
};

export interface AuthRepo {
  findCredentials(userName: string): Promise<Credentials | undefined>;
  createSession(session: NewSession): Promise<void>;
  /** The session with this token hash, if it is not revoked or expired. */
  findLiveSession(tokenHash: string, now: Date): Promise<Session | undefined>;
  touchSession(sessionId: string, now: Date, renewedExpiresAt?: Date): Promise<void>;
  revokeSession(tokenHash: string, now: Date): Promise<void>;
  findProfile(userId: string): Promise<UserProfile | undefined>;
}
