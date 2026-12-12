import type { UserRole } from "@/modules/users/entities/user.js";

const DAY_MS = 24 * 60 * 60 * 1000;

// Sessions last 30 days. Activity renews them, so regular users are not signed out.
export const SESSION_LIFETIME_MS = 30 * DAY_MS;
/** A session with less than this left is renewed for a full lifetime when used. */
export const SESSION_RENEW_WHEN_LEFT_MS = 7 * DAY_MS;
/** How often, at most, a session's last use is written down. */
export const SESSION_TOUCH_INTERVAL_MS = 60 * 60 * 1000;

/** A live session and who it belongs to. */
export type Session = {
  sessionId: string;
  userId: string;
  userName: string;
  role: UserRole;
  expiresAt: Date;
  lastUsedAt: Date | null;
  /** Whether its cookie outlives the browser. */
  persistent: boolean;
};

export function sessionExpiry(now: Date) {
  return new Date(now.getTime() + SESSION_LIFETIME_MS);
}

/**
 * What using a session at `now` changes: nothing; only its last use; or, close to expiring,
 * its last use and a new expiry.
 */
export function sessionRefresh(
  session: Pick<Session, "expiresAt" | "lastUsedAt">,
  now: Date,
): { touch: false } | { touch: true; renewedExpiresAt: Date | undefined } {
  const timeLeft = session.expiresAt.getTime() - now.getTime();
  const sinceLastUse = now.getTime() - (session.lastUsedAt?.getTime() ?? 0);
  const renew = timeLeft < SESSION_RENEW_WHEN_LEFT_MS;
  if (!renew && sinceLastUse <= SESSION_TOUCH_INTERVAL_MS) return { touch: false };
  return { touch: true, renewedExpiresAt: renew ? sessionExpiry(now) : undefined };
}
