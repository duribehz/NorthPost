import type { MiddlewareHandler } from "hono";

import type { UserRole } from "@/modules/users/entities/user.js";
import type { State } from "./state.js";

type Rule = { prefix: string; methods: "any" | readonly string[] };

/** Only admins delete an order (its payments a seller can still correct). */
const DELETE_ORDER = /^\/v1\/orders\/[^/]+$/;

/**
 * What a seller may reach: their session, everything about orders but deleting them, and reading
 * the branches, dishes and users an order needs. Admins and the super admin reach everything.
 */
const SELLER_RULES: readonly Rule[] = [
  { prefix: "/v1/auth", methods: "any" },
  { prefix: "/v1/orders", methods: "any" },
  { prefix: "/v1/branches", methods: ["GET"] },
  { prefix: "/v1/items", methods: ["GET"] },
  { prefix: "/v1/users", methods: ["GET"] },
];

export function canAccess(role: UserRole, method: string, path: string) {
  if (role !== "seller") return true;
  if (method.toUpperCase() === "DELETE" && DELETE_ORDER.test(path)) return false;
  return SELLER_RULES.some(
    (rule) =>
      (path === rule.prefix || path.startsWith(`${rule.prefix}/`)) &&
      (rule.methods === "any" || rule.methods.includes(method.toUpperCase())),
  );
}

/**
 * Refuses what the signed-in user's role doesn't allow. Requests without a session (public
 * paths, login and logout) were already let through by `authenticateRequest`.
 */
export const authorizeRequest: MiddlewareHandler<State> = async (context, next) => {
  const role = context.get("userRole");
  if (role && !canAccess(role, context.req.method, new URL(context.req.url).pathname)) {
    return context.json(
      { error: { code: "FORBIDDEN", message: "Your role doesn't allow this" } },
      403,
    );
  }
  await next();
};
