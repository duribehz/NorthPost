import { Err, Ok, type Result } from "oxide.ts";

import { createBranch, type Branch, type InvalidBranchNameError } from "../entities/branch.js";
import type { BranchRepo } from "../interfaces/branch-repo.js";
import { CreateBranchRequest } from "./create-branch.js";
import { BranchNameConflictError, BranchNotFoundError } from "./errors.js";

export const UpdateBranchRequest = CreateBranchRequest.openapi("UpdateBranch");

export type UpdateBranchRequest = CreateBranchRequest;

export type UpdateBranchError =
  | InvalidBranchNameError
  | BranchNameConflictError
  | BranchNotFoundError;

/** Renames a branch. */
export async function updateBranchUseCase(
  branchId: string,
  data: UpdateBranchRequest,
  deps: { branchRepo: BranchRepo },
): Promise<Result<Branch, UpdateBranchError>> {
  const changes = createBranch(data);
  if (changes.isErr()) return changes;

  const { name } = changes.unwrap();
  if (await deps.branchRepo.nameTaken(name, branchId)) return Err(new BranchNameConflictError());

  const updated = await deps.branchRepo.update(branchId, { name });
  return updated ? Ok(updated) : Err(new BranchNotFoundError());
}
