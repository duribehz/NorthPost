import { Err, Ok, type Result } from "oxide.ts";

const MAX_NAME_LENGTH = 200;

/** A store where orders are taken and delivered, e.g. "Centro". */
export type Branch = {
  id: string;
  name: string;
};

export type NewBranch = Pick<Branch, "name">;

// Rule: a branch has a name of 1 to 200 characters, trimmed.

export class InvalidBranchNameError extends Error {
  readonly code = "INVALID_BRANCH_NAME";
  readonly kind = "invalid";
  constructor() {
    super(`Branch name must have between 1 and ${MAX_NAME_LENGTH} characters`);
  }
}

export function createBranch(data: NewBranch): Result<NewBranch, InvalidBranchNameError> {
  const name = data.name.trim();
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) return Err(new InvalidBranchNameError());
  return Ok({ name });
}
