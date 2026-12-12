import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import {
  clearedSessionCookie,
  readSessionToken,
  sessionCookie,
  useSecureCookie,
} from "@/infrastructure/http/auth-middleware.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { decoyPasswordHash, verifyPassword } from "@/infrastructure/password.js";
import { generateSessionToken, hashSessionToken } from "@/infrastructure/session-token.js";
import { toUserResponse, UserResponse } from "../../users/usecases/user-response.js";
import { DrizzleAuthRepo } from "../repositories/auth-repo.js";
import { getCurrentUserUseCase } from "../usecases/get-current-user.js";
import { LoginRequest, loginUseCase } from "../usecases/login.js";
import { logoutUseCase } from "../usecases/logout.js";

const AuthResponse = z.object({ data: UserResponse });

export const authRouter = new OpenAPIHono<State>({
  defaultHook: (result, context) => {
    if (!result.success) {
      return context.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

authRouter.openapi(
  createRoute({
    method: "post",
    path: "/login",
    operationId: "postAuthLogin",
    tags: ["Authentication"],
    summary: "Start a user session",
    description: "Answers with the user and sets the http-only session cookie.",
    request: {
      body: { required: true, content: { "application/json": { schema: LoginRequest } } },
    },
    responses: {
      200: {
        description: "User signed in",
        content: { "application/json": { schema: AuthResponse } },
      },
      400: {
        description: "Invalid login data",
        content: { "application/json": { schema: errorSchema } },
      },
      401: {
        description: "Invalid credentials",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (context) => {
    const result = await loginUseCase(
      context.req.valid("json"),
      {
        ipAddress: context.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        userAgent: context.req.header("user-agent") ?? null,
      },
      authDeps(context.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    const { token, persistent, user } = result.unwrap();
    context.header(
      "Set-Cookie",
      sessionCookie(token, useSecureCookie(context.req.url), persistent),
    );
    context.header("Cache-Control", "no-store");
    return context.json({ data: toUserResponse(user) }, 200);
  },
);

authRouter.openapi(
  createRoute({
    method: "get",
    path: "/me",
    operationId: "getAuthMe",
    tags: ["Authentication"],
    summary: "Get the signed-in user",
    responses: {
      200: {
        description: "Current user",
        content: { "application/json": { schema: AuthResponse } },
      },
      401: {
        description: "Sign in required",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (context) => {
    const result = await getCurrentUserUseCase(context.get("userId"), authDeps(context.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return context.json(body, status);
    }
    context.header("Cache-Control", "no-store");
    return context.json({ data: toUserResponse(result.unwrap()) }, 200);
  },
);

authRouter.openapi(
  createRoute({
    method: "post",
    path: "/logout",
    operationId: "postAuthLogout",
    tags: ["Authentication"],
    summary: "End the current session",
    responses: { 204: { description: "Session ended" } },
  }),
  async (context) => {
    const token = readSessionToken(context.req.header("Cookie"));
    if (token) await logoutUseCase(token, authDeps(context.get("db")));
    context.header("Set-Cookie", clearedSessionCookie(useSecureCookie(context.req.url)));
    return context.body(null, 204);
  },
);

function authDeps(db: Executor) {
  return {
    authRepo: new DrizzleAuthRepo(db),
    verifyPassword,
    decoyPasswordHash,
    generateToken: generateSessionToken,
    hashToken: hashSessionToken,
    now: () => new Date(),
  };
}
