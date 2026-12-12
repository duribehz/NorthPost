import type { MiddlewareHandler } from "hono";

import { hashSessionToken } from "@/infrastructure/session-token.js";
import { SESSION_LIFETIME_MS } from "@/modules/auth/entities/session.js";
import { DrizzleAuthRepo } from "@/modules/auth/repositories/auth-repo.js";
import { authenticateSessionUseCase } from "@/modules/auth/usecases/authenticate-session.js";
import type { State } from "./state.js";

const SESSION_COOKIE_MAX_AGE_SECONDS = SESSION_LIFETIME_MS / 1000;

export const AUTH_SESSION_COOKIE = "northpost_session";

/** Paths anyone can reach without signing in. */
const PUBLIC_PATHS = new Set(["/v1/openapi.json", "/docs/scalar"]);
/** Paths that work with or without a session. */
const SESSION_OPTIONAL_PATHS = new Set(["/v1/auth/login", "/v1/auth/logout"]);

export function readSessionToken(cookieHeader: string | undefined) {
  if (!cookieHeader) return undefined;
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${AUTH_SESSION_COOKIE}=`));
  return cookie?.slice(AUTH_SESSION_COOKIE.length + 1) || undefined;
}

/** A persistent cookie lasts as long as the session; otherwise it ends when the browser closes. */
export function sessionCookie(token: string, secure: boolean, persistent: boolean) {
  const maxAge = persistent ? `; Max-Age=${SESSION_COOKIE_MAX_AGE_SECONDS}` : "";
  return `${AUTH_SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax${maxAge}${secure ? "; Secure" : ""}`;
}

export function clearedSessionCookie(secure: boolean) {
  return `${AUTH_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export function useSecureCookie(url: string) {
  return process.env.NODE_ENV === "production" || url.startsWith("https://");
}

/**
 * Lets a request through only with a live session cookie, and puts who is signed in on the
 * context. Writes from another site's page are refused.
 */
export const authenticateRequest: MiddlewareHandler<State> = async (context, next) => {
  const path = new URL(context.req.url).pathname;
  if (PUBLIC_PATHS.has(path)) return next();

  const method = context.req.method.toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const origin = context.req.header("Origin");
    if (origin && origin !== (process.env.WEB_ORIGIN ?? "http://localhost:5173")) {
      return context.json(
        { error: { code: "INVALID_ORIGIN", message: "Request origin is not allowed" } },
        403,
      );
    }
  }

  const token = readSessionToken(context.req.header("Cookie"));
  if (!token) {
    if (SESSION_OPTIONAL_PATHS.has(path)) return next();
    return context.json({ error: { code: "UNAUTHENTICATED", message: "Sign in required" } }, 401);
  }

  const authenticated = await authenticateSessionUseCase(token, {
    authRepo: new DrizzleAuthRepo(context.get("db")),
    hashToken: hashSessionToken,
    now: () => new Date(),
  });
  if (!authenticated) {
    if (SESSION_OPTIONAL_PATHS.has(path)) return next();
    return context.json({ error: { code: "UNAUTHENTICATED", message: "Session expired" } }, 401);
  }

  const { session, tokenHash, renewed } = authenticated;
  if (renewed)
    context.header(
      "Set-Cookie",
      sessionCookie(token, useSecureCookie(context.req.url), session.persistent),
    );
  context.set("userId", session.userId);
  context.set("userName", session.userName);
  context.set("userRole", session.role);
  context.set("sessionId", session.sessionId);
  context.set("sessionTokenHash", tokenHash);
  await next();
};
