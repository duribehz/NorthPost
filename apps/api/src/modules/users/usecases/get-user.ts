import { Err, Ok, type Result } from "oxide.ts";

import type { UserProfile } from "../entities/user.js";
import type { UserRepo } from "../interfaces/user-repo.js";
import { UserNotFoundError } from "./errors.js";

export async function getUserUseCase(
  userId: string,
  deps: { userRepo: UserRepo },
): Promise<Result<UserProfile, UserNotFoundError>> {
  const user = await deps.userRepo.findById(userId);
  return user ? Ok(user) : Err(new UserNotFoundError());
}
