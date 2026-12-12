/** Errors more than one auth use case returns. */

export class InvalidCredentialsError extends Error {
  readonly code = "INVALID_CREDENTIALS";
  readonly kind = "unauthorized";
  constructor(message = "Invalid user name or password") {
    super(message);
  }
}

export class UnauthenticatedError extends Error {
  readonly code = "UNAUTHENTICATED";
  readonly kind = "unauthorized";
  constructor() {
    super("Sign in required");
  }
}
