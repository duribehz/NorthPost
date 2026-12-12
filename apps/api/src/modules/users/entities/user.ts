import { Err, Ok, type Result } from "oxide.ts";

export const USER_ROLES = ["super_admin", "admin", "seller"] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** The roles someone can be given from the app: the super admin is made only at startup. */
export const ASSIGNABLE_ROLES = ["admin", "seller"] as const satisfies readonly UserRole[];

/** Someone who takes or delivers orders. */
export type User = {
  id: string;
  firstName: string;
  lastName: string;
  userName: string;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
};

/** A user as others see them: everything but the password. */
export type UserProfile = Omit<User, "passwordHash">;

export type NewUser = Pick<User, "firstName" | "lastName" | "userName" | "passwordHash" | "role">;

export type UserChanges = Partial<NewUser>;

export class SuperAdminLockedError extends Error {
  readonly code = "SUPER_ADMIN_LOCKED";
  readonly kind = "forbidden";
  constructor() {
    super("The super admin can't be edited or deleted");
  }
}

export class CannotDeleteSelfError extends Error {
  readonly code = "CANNOT_DELETE_SELF";
  readonly kind = "conflict";
  constructor() {
    super("You can't delete your own user");
  }
}

export class CannotChangeOwnRoleError extends Error {
  readonly code = "CANNOT_CHANGE_OWN_ROLE";
  readonly kind = "conflict";
  constructor() {
    super("You can't change your own role");
  }
}

/** Nobody edits the super admin, not even themselves. */
export function checkEditable(
  target: Pick<UserProfile, "role">,
): Result<void, SuperAdminLockedError> {
  return target.role === "super_admin" ? Err(new SuperAdminLockedError()) : Ok(undefined);
}

/** Only someone else may delete a user, and never the super admin. */
export function checkDeletable(
  target: Pick<UserProfile, "id" | "role">,
  actorId: string,
): Result<void, SuperAdminLockedError | CannotDeleteSelfError> {
  if (target.role === "super_admin") return Err(new SuperAdminLockedError());
  if (target.id === actorId) return Err(new CannotDeleteSelfError());
  return Ok(undefined);
}

/** Changing your own role could leave nobody able to manage users. */
export function checkRoleChange(
  target: Pick<UserProfile, "id" | "role">,
  newRole: UserRole | undefined,
  actorId: string,
): Result<void, CannotChangeOwnRoleError> {
  if (newRole === undefined || newRole === target.role || target.id !== actorId)
    return Ok(undefined);
  return Err(new CannotChangeOwnRoleError());
}
