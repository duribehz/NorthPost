import type { ErrorHandler } from "hono";

/**
 * Last resort for thrown errors. Use cases return expected errors as `Result` values and each
 * route maps them with `errorResponse`; anything that reaches here is unexpected and becomes a 500.
 */
export const errorHandler: ErrorHandler = (error, context) => {
  console.error(error);

  return context.json(
    { error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected error occurred" } },
    500,
  );
};
