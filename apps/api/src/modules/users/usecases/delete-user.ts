import { Err, Ok, type Result } from "oxide.ts";

import type { UserProfile } from "../entities/user.js";
import type { UserRepo } from "../interfaces/user-repo.js";
import { UserNotFoundError } from "./errors.js";

export class UserInUseError extends Error {
  readonly code = "USER_IN_USE";
  readonly kind = "conflict";
  constructor() {
    super("The user took or delivered one or more orders");
  }
}

export type DeleteUserError = UserInUseError | UserNotFoundError;

/** Deletes a user, but only when no order was taken or delivered by them. */
export async function deleteUserUseCase(
  userId: string,
  deps: { userRepo: UserRepo },
): Promise<Result<UserProfile, DeleteUserError>> {
  const outcome = await deps.userRepo.delete(userId);
  switch (outcome.status) {
    case "deleted":
      return Ok(outcome.user);
    case "not_found":
      return Err(new UserNotFoundError());
    case "in_use":
      return Err(new UserInUseError());
  }
}
