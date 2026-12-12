import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import { createBranch, type Branch, type InvalidBranchNameError } from "../entities/branch.js";
import type { BranchRepo } from "../interfaces/branch-repo.js";
import { BranchNameConflictError } from "./errors.js";

export const CreateBranchRequest = z
  .object({
    name: z.string().trim().min(1).max(200),
  })
  .openapi("CreateBranch");

export type CreateBranchRequest = z.infer<typeof CreateBranchRequest>;

export type CreateBranchError = InvalidBranchNameError | BranchNameConflictError;

export async function createBranchUseCase(
  data: CreateBranchRequest,
  deps: { branchRepo: BranchRepo },
): Promise<Result<Branch, CreateBranchError>> {
  const branch = createBranch(data);
  if (branch.isErr()) return branch;

  const created = await deps.branchRepo.insert(branch.unwrap());
  return created ? Ok(created) : Err(new BranchNameConflictError());
}
