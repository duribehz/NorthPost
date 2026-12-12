/** Errors more than one user use case returns. */

export class UserNotFoundError extends Error {
  readonly code = "USER_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("User not found");
  }
}

export class UserNameConflictError extends Error {
  readonly code = "USER_NAME_CONFLICT";
  readonly kind = "conflict";
  constructor() {
    super("A user with this user name already exists");
  }
}
