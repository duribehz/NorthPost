import { describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import type { Executor } from "../database/client.js";
import { hashSessionToken } from "../session-token.js";
import type { State } from "./state.js";

const liveTokenHash = hashSessionToken("live-token");
const session = {
  sessionId: "20000000-0000-4000-8000-000000000001",
  userId: "10000000-0000-4000-8000-000000000001",
  userName: "ana",
  expiresAt: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
  lastUsedAt: new Date(),
  persistent: true,
};

mock.module("@/modules/auth/repositories/auth-repo.js", () => ({
  DrizzleAuthRepo: function () {
    return {
      findLiveSession: async (tokenHash: string) =>
        tokenHash === liveTokenHash ? session : undefined,
      touchSession: async () => {},
    };
  },
}));

const { authenticateRequest } = await import("./auth-middleware.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();
  app.use("*", async (context, next) => {
    context.set("db", {} as Executor);
    await next();
  });
  app.use("*", authenticateRequest);
  app.get("/v1/orders", (context) => context.text(`orders for ${context.get("userName")}`));
  app.post("/v1/orders", (context) => context.text("created"));
  app.post("/v1/auth/login", (context) => context.text("login"));
  app.get("/v1/openapi.json", (context) => context.text("spec"));
  app.get("/docs/scalar", (context) => context.text("docs"));
  return app;
}

describe("session authentication", () => {
  test("refuses protected requests without a session cookie", async () => {
    const response = await createTestApp().request("/v1/orders");

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Sign in required" },
    });
  });

  test("refuses an expired or revoked session", async () => {
    const response = await createTestApp().request("/v1/orders", {
      headers: { Cookie: "northpost_session=old-token" },
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { message: "Session expired" } });
  });

  test("lets a live session through and says who is signed in", async () => {
    const response = await createTestApp().request("/v1/orders", {
      headers: { Cookie: "theme=dark; northpost_session=live-token" },
    });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("orders for ana");
  });

  test("leaves login and the API docs open", async () => {
    const app = createTestApp();

    expect((await app.request("/v1/auth/login", { method: "POST" })).status).toBe(200);
    expect((await app.request("/v1/openapi.json")).status).toBe(200);
    expect((await app.request("/docs/scalar")).status).toBe(200);
  });

  test("refuses writes from another site", async () => {
    const response = await createTestApp().request("/v1/orders", {
      method: "POST",
      headers: { Cookie: "northpost_session=live-token", Origin: "https://evil.example" },
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "INVALID_ORIGIN" } });
  });
});
