import { Err, Ok, type Result } from "oxide.ts";

import type { Branch } from "../entities/branch.js";
import type { BranchRepo } from "../interfaces/branch-repo.js";
import { BranchNotFoundError } from "./errors.js";

export async function getBranchUseCase(
  branchId: string,
  deps: { branchRepo: BranchRepo },
): Promise<Result<Branch, BranchNotFoundError>> {
  const branch = await deps.branchRepo.findById(branchId);
  return branch ? Ok(branch) : Err(new BranchNotFoundError());
}
