import type { UserRole } from "@/modules/users/entities/user.js";
import type { Executor } from "../database/client.js";

export type State = {
  Variables: {
    db: Executor;
    /** Who is signed in; set by `authenticateRequest` on every protected route. */
    userId: string;
    userName: string;
    userRole: UserRole;
    sessionId: string;
    sessionTokenHash: string;
  };
};
