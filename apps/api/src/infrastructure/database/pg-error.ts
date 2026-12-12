export const PG_UNIQUE_VIOLATION = "23505";
export const PG_FOREIGN_KEY_VIOLATION = "23503";

/**
 * Whether a failed query broke the given Postgres error code. Drizzle wraps the driver's error
 * in a DrizzleQueryError, so the code is looked for on the error and on its cause.
 */
export function isPgError(error: unknown, code: string): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === code) return true;
  return "cause" in error && isPgError(error.cause, code);
}
