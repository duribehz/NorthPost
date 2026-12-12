import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import type { UserChanges, UserProfile } from "../entities/user.js";
import type { UserRepo } from "../interfaces/user-repo.js";
import { CreateUserRequest } from "./create-user.js";
import { UserNameConflictError, UserNotFoundError } from "./errors.js";

export const UpdateUserRequest = CreateUserRequest.partial().openapi("UpdateUser");

export type UpdateUserRequest = z.infer<typeof UpdateUserRequest>;

export type UpdateUserError = UserNotFoundError | UserNameConflictError;

/** Changes any of a user's names or password; fields left out stay as they are. */
export async function updateUserUseCase(
  userId: string,
  data: UpdateUserRequest,
  deps: { userRepo: UserRepo; hashPassword: (password: string) => Promise<string> },
): Promise<Result<UserProfile, UpdateUserError>> {
  if (data.userName !== undefined && (await deps.userRepo.userNameTaken(data.userName, userId))) {
    return Err(new UserNameConflictError());
  }

  const changes: UserChanges = {};
  if (data.firstName !== undefined) changes.firstName = data.firstName;
  if (data.lastName !== undefined) changes.lastName = data.lastName;
  if (data.userName !== undefined) changes.userName = data.userName;
  if (data.password !== undefined) changes.passwordHash = await deps.hashPassword(data.password);

  const updated =
    Object.keys(changes).length > 0
      ? await deps.userRepo.update(userId, changes)
      : await deps.userRepo.findById(userId);
  return updated ? Ok(updated) : Err(new UserNotFoundError());
}
