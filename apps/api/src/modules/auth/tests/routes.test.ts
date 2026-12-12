import { beforeEach, describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import { hashPassword } from "@/infrastructure/password.js";
import { hashSessionToken } from "@/infrastructure/session-token.js";
import type { UserProfile } from "../../users/entities/user.js";
import type { AuthRepo, Credentials, NewSession } from "../interfaces/auth-repo.js";

const now = new Date("2026-12-12T12:00:00.000Z");
const user: UserProfile = {
  id: "10000000-0000-4000-8000-000000000001",
  firstName: "Ana",
  lastName: "López",
  userName: "ana",
  role: "admin",
  createdAt: now,
};
const credentials: Credentials = {
  userId: user.id,
  passwordHash: await hashPassword("long-password-123"),
};

// Only the Drizzle repo is replaced: the routes run the real use cases and password checks.
const authRepo = {
  findCredentials: mock(async (_userName: string): Promise<Credentials | undefined> => credentials),
  createSession: mock(async (_session: NewSession) => {}),
  findLiveSession: mock(async () => undefined),
  touchSession: mock(async () => {}),
  revokeSession: mock(async (_tokenHash: string, _now: Date) => {}),
  findProfile: mock(async (_userId: string): Promise<UserProfile | undefined> => user),
} satisfies AuthRepo;

mock.module("../repositories/auth-repo.js", () => ({
  DrizzleAuthRepo: function () {
    return authRepo;
  },
}));

const { authRouter } = await import("../routers/auth.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", {} as Executor);
    context.set("userId", user.id);
    await next();
  });
  app.route("/v1/auth", authRouter);
  configureOpenApi(app);
  return app;
}

beforeEach(() => {
  for (const fn of Object.values(authRepo)) fn.mockClear();
});

function login(body: unknown) {
  return createTestApp().request("/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", "user-agent": "test-agent" },
    body: JSON.stringify(body),
  });
}

describe("authentication routes", () => {
  test("signs in with an http-only session cookie and stores only the token's hash", async () => {
    const response = await login({ userName: " ANA ", password: "long-password-123" });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { ...user, createdAt: now.toISOString() } });
    expect(response.headers.get("Cache-Control")).toBe("no-store");

    const cookie = response.headers.get("Set-Cookie")!;
    expect(cookie).toMatch(
      /^northpost_session=[\w-]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=2592000$/,
    );
    const token = cookie.split(";")[0]!.split("=")[1]!;

    expect(authRepo.findCredentials).toHaveBeenCalledWith("ana");
    const stored = authRepo.createSession.mock.lastCall![0];
    expect(stored.tokenHash).toBe(hashSessionToken(token));
    expect(stored.tokenHash).not.toBe(token);
    expect(stored.userAgent).toBe("test-agent");
    expect(stored.persistent).toBe(true);
  });

  test("without remember, the cookie ends with the browser", async () => {
    const response = await login({
      userName: "ana",
      password: "long-password-123",
      remember: false,
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("Set-Cookie")).toMatch(
      /^northpost_session=[\w-]+; Path=\/; HttpOnly; SameSite=Lax$/,
    );
    expect(authRepo.createSession.mock.lastCall![0].persistent).toBe(false);
  });

  test("refuses a wrong password without saying which part was wrong", async () => {
    const response = await login({ userName: "ana", password: "wrong-password" });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "INVALID_CREDENTIALS", message: "Invalid user name or password" },
    });
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(authRepo.createSession).not.toHaveBeenCalled();
  });

  test("answers an unknown user name exactly like a wrong password", async () => {
    authRepo.findCredentials.mockImplementationOnce(async () => undefined);
    const response = await login({ userName: "nadie", password: "long-password-123" });

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: "INVALID_CREDENTIALS" } });
    expect(authRepo.createSession).not.toHaveBeenCalled();
  });

  test("rejects an empty login", async () => {
    const response = await login({ userName: "", password: "" });

    expect(response.status).toBe(400);
  });

  test("answers who is signed in", async () => {
    const response = await createTestApp().request("/v1/auth/me");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { ...user, createdAt: now.toISOString() } });
    expect(authRepo.findProfile).toHaveBeenCalledWith(user.id);
  });

  test("signs out: revokes the session and clears the cookie", async () => {
    const response = await createTestApp().request("/v1/auth/logout", {
      method: "POST",
      headers: { Cookie: "northpost_session=opaque-token" },
    });

    expect(response.status).toBe(204);
    expect(authRepo.revokeSession).toHaveBeenCalledWith(
      hashSessionToken("opaque-token"),
      expect.any(Date),
    );
    expect(response.headers.get("Set-Cookie")).toBe(
      "northpost_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
    );
  });

  test("publishes the auth operations in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as { paths: Record<string, Record<string, unknown>> };

    expect(document.paths["/v1/auth/login"]?.post).toBeDefined();
    expect(document.paths["/v1/auth/me"]?.get).toBeDefined();
    expect(document.paths["/v1/auth/logout"]?.post).toBeDefined();
  });
});
