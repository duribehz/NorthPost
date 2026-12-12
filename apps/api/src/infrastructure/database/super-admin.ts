import { eq } from "drizzle-orm";

import { hashPassword } from "@/infrastructure/password.js";
import type { Executor } from "./client.js";
import { isPgError, PG_UNIQUE_VIOLATION } from "./pg-error.js";
import { users } from "./schema/users.js";

export type InitialUser = {
  firstName: string;
  lastName: string;
  userName: string;
  password: string;
};

/** The super admin's details from INITIAL_USER_*; undefined when any is missing or invalid. */
export function readInitialUser(env: Record<string, string | undefined>): InitialUser | undefined {
  const firstName = env.INITIAL_USER_FIRST_NAME?.trim();
  const lastName = env.INITIAL_USER_LAST_NAME?.trim();
  const userName = env.INITIAL_USER_USERNAME?.trim().toLowerCase();
  const password = env.INITIAL_USER_PASSWORD;
  if (!firstName || !lastName || !userName || !password) return undefined;
  if (userName.length < 3 || userName.length > 100) return undefined;
  if (password.length < 12 || password.length > 200) return undefined;
  return { firstName, lastName, userName, password };
}

export type EnsureSuperAdminOutcome = "exists" | "created" | "missing_config" | "user_name_taken";

/**
 * Makes the super admin the first time the server starts. Once one exists this changes
 * nothing, so editing INITIAL_USER_* later has no effect.
 */
export async function ensureSuperAdmin(
  conn: Executor,
  env: Record<string, string | undefined>,
): Promise<EnsureSuperAdminOutcome> {
  const [existing] = await conn
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, "super_admin"));
  if (existing) return "exists";

  const initial = readInitialUser(env);
  if (!initial) return "missing_config";

  try {
    await conn.insert(users).values({
      firstName: initial.firstName,
      lastName: initial.lastName,
      userName: initial.userName,
      passwordHash: await hashPassword(initial.password),
      role: "super_admin",
    });
    return "created";
  } catch (error) {
    if (!isPgError(error, PG_UNIQUE_VIOLATION)) throw error;
    // Another server made the super admin first, or the user name belongs to someone else.
    const [madeMeanwhile] = await conn
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, "super_admin"));
    return madeMeanwhile ? "exists" : "user_name_taken";
  }
}

/** Runs `ensureSuperAdmin` and says what happened in the server log. */
export async function bootstrapSuperAdmin(conn: Executor, env: Record<string, string | undefined>) {
  const outcome = await ensureSuperAdmin(conn, env);
  switch (outcome) {
    case "created":
      console.log(`Created the super admin, ${readInitialUser(env)?.userName}`);
      break;
    case "missing_config":
      console.warn(
        "There is no super admin yet. Set INITIAL_USER_FIRST_NAME, INITIAL_USER_LAST_NAME, a 3-100 character INITIAL_USER_USERNAME and a 12-200 character INITIAL_USER_PASSWORD, then restart the server.",
      );
      break;
    case "user_name_taken":
      console.warn(
        `There is no super admin yet, and the user name in INITIAL_USER_USERNAME is already taken. Choose another one and restart the server.`,
      );
      break;
  }
  return outcome;
}
