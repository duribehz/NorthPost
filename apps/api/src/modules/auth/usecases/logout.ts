import type { AuthRepo } from "../interfaces/auth-repo.js";

/** Ends the session the token belongs to, if any. */
export function logoutUseCase(
  token: string,
  deps: { authRepo: AuthRepo; hashToken: (token: string) => string; now: () => Date },
): Promise<void> {
  return deps.authRepo.revokeSession(deps.hashToken(token), deps.now());
}
