import type { NewUser, UserChanges, UserProfile } from "../entities/user.js";

/** What deleting a user ended in. */
export type DeleteUserOutcome =
  | { status: "deleted"; user: UserProfile }
  | { status: "not_found" }
  /** An order was taken or delivered by the user. */
  | { status: "in_use" };

export interface UserRepo {
  /** All users, ordered by last name, first name and user name. */
  findAll(): Promise<UserProfile[]>;
  findById(id: string): Promise<UserProfile | undefined>;
  /** Stores a new user. Returns undefined, storing nothing, when the user name is taken. */
  insert(user: NewUser): Promise<UserProfile | undefined>;
  /** Whether another user than `exceptId` already has `userName`. */
  userNameTaken(userName: string, exceptId: string): Promise<boolean>;
  /** Returns undefined when the user does not exist. */
  update(id: string, changes: UserChanges): Promise<UserProfile | undefined>;
  delete(id: string): Promise<DeleteUserOutcome>;
  /** Signs the user out everywhere, except in `exceptSessionId`. */
  revokeSessions(userId: string, exceptSessionId?: string): Promise<void>;
}
