import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import {
  checkEditable,
  checkRoleChange,
  type CannotChangeOwnRoleError,
  type SuperAdminLockedError,
  type UserChanges,
  type UserProfile,
} from "../entities/user.js";
import type { UserRepo } from "../interfaces/user-repo.js";
import { CreateUserRequest } from "./create-user.js";
import { UserNameConflictError, UserNotFoundError } from "./errors.js";

export const UpdateUserRequest = CreateUserRequest.partial().openapi("UpdateUser");

export type UpdateUserRequest = z.infer<typeof UpdateUserRequest>;

export type UpdateUserError =
  | UserNotFoundError
  | UserNameConflictError
  | SuperAdminLockedError
  | CannotChangeOwnRoleError;

/** Who is making the change, and from which session. */
export type Actor = { userId: string; sessionId: string };

/**
 * Changes any of a user's names, role or password; fields left out stay as they are. A new
 * password signs the user out everywhere else.
 */
export async function updateUserUseCase(
  userId: string,
  data: UpdateUserRequest,
  actor: Actor,
  deps: { userRepo: UserRepo; hashPassword: (password: string) => Promise<string> },
): Promise<Result<UserProfile, UpdateUserError>> {
  const target = await deps.userRepo.findById(userId);
  if (!target) return Err(new UserNotFoundError());

  const editable = checkEditable(target);
  if (editable.isErr()) return Err(editable.unwrapErr());
  const roleChange = checkRoleChange(target, data.role, actor.userId);
  if (roleChange.isErr()) return Err(roleChange.unwrapErr());

  if (data.userName !== undefined && (await deps.userRepo.userNameTaken(data.userName, userId))) {
    return Err(new UserNameConflictError());
  }

  const changes: UserChanges = {};
  if (data.firstName !== undefined) changes.firstName = data.firstName;
  if (data.lastName !== undefined) changes.lastName = data.lastName;
  if (data.userName !== undefined) changes.userName = data.userName;
  if (data.role !== undefined) changes.role = data.role;
  if (data.password !== undefined) changes.passwordHash = await deps.hashPassword(data.password);

  if (Object.keys(changes).length === 0) return Ok(target);
  const updated = await deps.userRepo.update(userId, changes);
  if (!updated) return Err(new UserNotFoundError());
  if (changes.passwordHash !== undefined) {
    // Whoever changes their own password stays signed in where they did it.
    await deps.userRepo.revokeSessions(
      userId,
      userId === actor.userId ? actor.sessionId : undefined,
    );
  }
  return Ok(updated);
}
