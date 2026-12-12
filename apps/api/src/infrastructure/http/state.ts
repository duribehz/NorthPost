import type { Executor } from "../database/client.js";

export type State = {
  Variables: {
    db: Executor;
    /** Who is signed in; set by `authenticateRequest` on every protected route. */
    userId: string;
    userName: string;
    sessionId: string;
    sessionTokenHash: string;
  };
};
