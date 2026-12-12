import type { Branch } from "../entities/branch.js";
import type { BranchRepo } from "../interfaces/branch-repo.js";

export function getBranchesUseCase(deps: { branchRepo: BranchRepo }): Promise<Branch[]> {
  return deps.branchRepo.findAll();
}
