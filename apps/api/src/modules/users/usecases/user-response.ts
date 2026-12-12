import { z } from "@hono/zod-openapi";
import { createSelectSchema } from "drizzle-zod";

import { users } from "@/infrastructure/database/schema/users.js";
import type { UserProfile } from "../entities/user.js";

/** A user as the API answers with it: never the password hash. */
export const UserResponse = createSelectSchema(users, { createdAt: z.iso.datetime() })
  .omit({ passwordHash: true })
  .openapi("User");

export function toUserResponse(user: UserProfile) {
  return { ...user, createdAt: user.createdAt.toISOString() };
}
