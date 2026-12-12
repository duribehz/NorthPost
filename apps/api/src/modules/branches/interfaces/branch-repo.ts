import type { Branch, NewBranch } from "../entities/branch.js";

/** What deleting a branch ended in. */
export type DeleteBranchOutcome =
  | { status: "deleted"; branch: Branch }
  | { status: "not_found" }
  /** An order belongs to the branch. */
  | { status: "in_use" };

export interface BranchRepo {
  /** All branches, ordered by name. */
  findAll(): Promise<Branch[]>;
  findById(id: string): Promise<Branch | undefined>;
  /** Stores a new branch. Returns undefined, storing nothing, when the name is taken. */
  insert(branch: NewBranch): Promise<Branch | undefined>;
  /** Whether another branch than `exceptId` already has `name`. */
  nameTaken(name: string, exceptId: string): Promise<boolean>;
  /** Returns undefined when the branch does not exist. */
  update(id: string, changes: NewBranch): Promise<Branch | undefined>;
  delete(id: string): Promise<DeleteBranchOutcome>;
}
