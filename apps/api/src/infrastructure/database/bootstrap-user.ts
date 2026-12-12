import { count } from "drizzle-orm";

import { hashPassword } from "@/infrastructure/password.js";
import { DB, pool } from "./client.js";
import { users } from "./schema/users.js";

// Creates the first user, so someone can sign in and create the rest from the app.

const firstName = process.env.INITIAL_USER_FIRST_NAME?.trim();
const lastName = process.env.INITIAL_USER_LAST_NAME?.trim();
const userName = process.env.INITIAL_USER_USERNAME?.trim().toLowerCase();
const password = process.env.INITIAL_USER_PASSWORD;

if (
  !firstName ||
  !lastName ||
  !userName ||
  userName.length < 3 ||
  userName.length > 100 ||
  !password ||
  password.length < 12 ||
  password.length > 200
) {
  throw new Error(
    "Set INITIAL_USER_FIRST_NAME, INITIAL_USER_LAST_NAME, a 3-100 character INITIAL_USER_USERNAME and a 12-200 character INITIAL_USER_PASSWORD",
  );
}

try {
  const passwordHash = await hashPassword(password);
  await DB.transaction(async (tx) => {
    const [existing] = await tx.select({ total: count() }).from(users);
    if (existing && existing.total > 0) {
      throw new Error("Users already exist; create more from the app");
    }
    await tx.insert(users).values({ firstName, lastName, userName, passwordHash });
  });
  console.log(`Created the first user, ${userName}`);
} finally {
  await pool.end();
}
