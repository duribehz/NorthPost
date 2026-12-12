import { sessionRefresh, type Session } from "../entities/session.js";
import type { AuthRepo } from "../interfaces/auth-repo.js";

/**
 * Finds the live session a token opens and records its use. Returns undefined when the token
 * opens none; `renewed` says the session got a new expiry, so the cookie must be sent again.
 */
export async function authenticateSessionUseCase(
  token: string,
  deps: { authRepo: AuthRepo; hashToken: (token: string) => string; now: () => Date },
): Promise<{ session: Session; tokenHash: string; renewed: boolean } | undefined> {
  const tokenHash = deps.hashToken(token);
  const now = deps.now();
  const session = await deps.authRepo.findLiveSession(tokenHash, now);
  if (!session) return undefined;

  const refresh = sessionRefresh(session, now);
  if (refresh.touch) {
    await deps.authRepo.touchSession(session.sessionId, now, refresh.renewedExpiresAt);
  }
  return { session, tokenHash, renewed: refresh.touch && refresh.renewedExpiresAt !== undefined };
}
