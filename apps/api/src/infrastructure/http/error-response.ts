/** What went wrong, from the point of view of whoever made the request. */
export type ErrorKind =
  | "invalid"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "unavailable";

/**
 * The shape every error a use case returns has. Modules don't import this: their error classes
 * just have these three fields, and TypeScript checks the shape where they reach a route.
 */
export type UseCaseError = { code: string; message: string; kind: ErrorKind };

const STATUS = {
  invalid: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  // Something the server depends on (like the email provider) is missing or failing.
  unavailable: 503,
} as const;

/**
 * Turns a use case error into the HTTP response body and status. The status is typed from the
 * error's kind: a use case that can only fail with `not_found` gives exactly 404.
 */
export function errorResponse<E extends UseCaseError>(error: E) {
  return {
    body: { error: { code: error.code, message: error.message } },
    status: STATUS[error.kind as E["kind"]],
  };
}
