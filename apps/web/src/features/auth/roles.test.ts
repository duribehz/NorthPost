import { describe, expect, test } from "bun:test";

import { canAccessPath, homePath } from "./roles";

describe("canAccessPath", () => {
  test("un vendedor solo entra a pedidos", () => {
    expect(canAccessPath("seller", "/orders")).toBe(true);
    expect(canAccessPath("seller", "/orders/123")).toBe(true);
    for (const path of ["/", "/menu", "/branches", "/users", "/ordersx"]) {
      expect(canAccessPath("seller", path)).toBe(false);
    }
  });

  test("admin y super admin entran a todo", () => {
    for (const role of ["admin", "super_admin"] as const) {
      expect(canAccessPath(role, "/users")).toBe(true);
      expect(canAccessPath(role, "/menu")).toBe(true);
    }
  });

  test("cada rol tiene su inicio", () => {
    expect(homePath("seller")).toBe("/orders");
    expect(homePath("admin")).toBe("/");
  });
});
