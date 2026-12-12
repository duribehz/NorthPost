/** Someone who takes or delivers orders. */
export type User = {
  id: string;
  firstName: string;
  lastName: string;
  userName: string;
  passwordHash: string;
  createdAt: Date;
};

/** A user as others see them: everything but the password. */
export type UserProfile = Omit<User, "passwordHash">;

export type NewUser = Pick<User, "firstName" | "lastName" | "userName" | "passwordHash">;

export type UserChanges = Partial<NewUser>;
