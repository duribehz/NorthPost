import { describe, expect, test } from "bun:test";
import { Hono } from "hono";

import type { UserRole } from "@/modules/users/entities/user.js";
import { authorizeRequest, canAccess } from "./authorize.js";
import type { State } from "./state.js";

describe("canAccess", () => {
  test.each([
    ["GET", "/v1/orders"],
    ["POST", "/v1/orders"],
    ["PATCH", "/v1/orders/1/status"],
    ["DELETE", "/v1/orders/1/payments/2"],
    ["GET", "/v1/branches"],
    ["GET", "/v1/items/1"],
    ["GET", "/v1/users"],
    ["GET", "/v1/auth/me"],
    ["POST", "/v1/auth/logout"],
  ])("a seller may %s %s", (method, path) => {
    expect(canAccess("seller", method, path)).toBe(true);
  });

  test.each([
    ["POST", "/v1/branches"],
    ["PATCH", "/v1/items/1"],
    ["DELETE", "/v1/items/1"],
    ["POST", "/v1/users"],
    ["PATCH", "/v1/users/1"],
    ["DELETE", "/v1/users/1"],
    ["GET", "/v1/ordersx"],
    ["DELETE", "/v1/orders/1"],
    ["GET", "/v1/dashboard/summary"],
    ["GET", "/v1/dashboard/production"],
  ])("a seller may not %s %s", (method, path) => {
    expect(canAccess("seller", method, path)).toBe(false);
  });

  test.each<UserRole>(["admin", "super_admin"])("%s may do anything", (role) => {
    expect(canAccess(role, "DELETE", "/v1/users/1")).toBe(true);
    expect(canAccess(role, "POST", "/v1/items")).toBe(true);
  });
});

describe("authorizeRequest", () => {
  function appFor(role: UserRole | undefined) {
    const app = new Hono<State>();
    app.use("*", async (context, next) => {
      if (role) context.set("userRole", role);
      await next();
    });
    app.use("*", authorizeRequest);
    app.all("*", (context) => context.text("ok"));
    return app;
  }

  test("refuses a seller with 403", async () => {
    const response = await appFor("seller").request("/v1/items", { method: "POST" });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: "FORBIDDEN", message: "Your role doesn't allow this" },
    });
  });

  test("lets an admin through", async () => {
    const response = await appFor("admin").request("/v1/items", { method: "POST" });
    expect(response.status).toBe(200);
  });

  test("leaves requests without a session to authentication", async () => {
    const response = await appFor(undefined).request("/v1/auth/login", { method: "POST" });
    expect(response.status).toBe(200);
  });
});
