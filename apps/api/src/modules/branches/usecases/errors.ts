/** Errors more than one branch use case returns. */

export class BranchNotFoundError extends Error {
  readonly code = "BRANCH_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Branch not found");
  }
}

export class BranchNameConflictError extends Error {
  readonly code = "BRANCH_NAME_CONFLICT";
  readonly kind = "conflict";
  constructor() {
    super("A branch with this name already exists");
  }
}
