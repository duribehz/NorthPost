import type { UserProfile } from "../entities/user.js";
import type { UserRepo } from "../interfaces/user-repo.js";

export function getUsersUseCase(deps: { userRepo: UserRepo }): Promise<UserProfile[]> {
  return deps.userRepo.findAll();
}
