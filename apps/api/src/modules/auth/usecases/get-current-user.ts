import { Err, Ok, type Result } from "oxide.ts";

import type { UserProfile } from "../../users/entities/user.js";
import type { AuthRepo } from "../interfaces/auth-repo.js";
import { UnauthenticatedError } from "./errors.js";

export async function getCurrentUserUseCase(
  userId: string,
  deps: { authRepo: AuthRepo },
): Promise<Result<UserProfile, UnauthenticatedError>> {
  const user = await deps.authRepo.findProfile(userId);
  return user ? Ok(user) : Err(new UnauthenticatedError());
}
