import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import type { UserProfile } from "../../users/entities/user.js";
import { sessionExpiry } from "../entities/session.js";
import type { AuthRepo } from "../interfaces/auth-repo.js";
import { InvalidCredentialsError } from "./errors.js";

export const LoginRequest = z
  .object({
    userName: z.string().trim().min(1).max(100).toLowerCase(),
    password: z.string().min(1).max(200),
    remember: z
      .boolean()
      .default(true)
      .describe("Keep the session after the browser closes; otherwise it ends with the browser."),
  })
  .openapi("Login");

export type LoginRequest = z.infer<typeof LoginRequest>;

export type LoginDeps = {
  authRepo: AuthRepo;
  verifyPassword: (password: string, storedHash: string) => Promise<boolean>;
  /** A hash checked when the user doesn't exist, so the answer takes as long either way. */
  decoyPasswordHash: () => Promise<string>;
  generateToken: () => string;
  hashToken: (token: string) => string;
  now: () => Date;
};

/** Starts a session for a user whose password matches. */
export async function loginUseCase(
  data: LoginRequest,
  client: { ipAddress: string | null; userAgent: string | null },
  deps: LoginDeps,
): Promise<
  Result<
    { token: string; expiresAt: Date; persistent: boolean; user: UserProfile },
    InvalidCredentialsError
  >
> {
  const credentials = await deps.authRepo.findCredentials(data.userName);
  // An unknown user name still checks a password, so the response time doesn't reveal which
  // user names exist.
  const storedHash = credentials?.passwordHash ?? (await deps.decoyPasswordHash());
  const matches = await deps.verifyPassword(data.password, storedHash);
  if (!credentials || !matches) return Err(new InvalidCredentialsError());

  const token = deps.generateToken();
  const expiresAt = sessionExpiry(deps.now());
  await deps.authRepo.createSession({
    userId: credentials.userId,
    tokenHash: deps.hashToken(token),
    expiresAt,
    persistent: data.remember,
    ...client,
  });

  const user = await deps.authRepo.findProfile(credentials.userId);
  if (!user) return Err(new InvalidCredentialsError());
  return Ok({ token, expiresAt, persistent: data.remember, user });
}
