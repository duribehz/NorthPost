import { Err, Ok, type Result } from "oxide.ts";

import type { Branch } from "../entities/branch.js";
import type { BranchRepo } from "../interfaces/branch-repo.js";
import { BranchNotFoundError } from "./errors.js";

export class BranchInUseError extends Error {
  readonly code = "BRANCH_IN_USE";
  readonly kind = "conflict";
  constructor() {
    super("The branch has one or more orders");
  }
}

export type DeleteBranchError = BranchInUseError | BranchNotFoundError;

/** Deletes a branch, but only when no order belongs to it. */
export async function deleteBranchUseCase(
  branchId: string,
  deps: { branchRepo: BranchRepo },
): Promise<Result<Branch, DeleteBranchError>> {
  const outcome = await deps.branchRepo.delete(branchId);
  switch (outcome.status) {
    case "deleted":
      return Ok(outcome.branch);
    case "not_found":
      return Err(new BranchNotFoundError());
    case "in_use":
      return Err(new BranchInUseError());
  }
}
