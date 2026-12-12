import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import { ASSIGNABLE_ROLES, type UserProfile } from "../entities/user.js";
import type { UserRepo } from "../interfaces/user-repo.js";
import { UserNameConflictError } from "./errors.js";

export const CreateUserRequest = z
  .object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(150),
    userName: z.string().trim().min(3).max(100).toLowerCase(),
    password: z.string().min(12).max(200),
    /** The super admin can't be made from the app. */
    role: z.enum(ASSIGNABLE_ROLES),
  })
  .openapi("CreateUser");

export type CreateUserRequest = z.infer<typeof CreateUserRequest>;

export async function createUserUseCase(
  data: CreateUserRequest,
  deps: { userRepo: UserRepo; hashPassword: (password: string) => Promise<string> },
): Promise<Result<UserProfile, UserNameConflictError>> {
  const created = await deps.userRepo.insert({
    firstName: data.firstName,
    lastName: data.lastName,
    userName: data.userName,
    passwordHash: await deps.hashPassword(data.password),
    role: data.role,
  });
  return created ? Ok(created) : Err(new UserNameConflictError());
}
