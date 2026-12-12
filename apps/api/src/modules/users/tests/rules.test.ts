import { describe, expect, test } from "bun:test";

import { checkDeletable, checkEditable, checkRoleChange } from "../entities/user.js";

const ana = { id: "ana", role: "seller" as const };
const boss = { id: "boss", role: "super_admin" as const };

describe("user rules", () => {
  test("only the super admin is locked", () => {
    expect(checkEditable(ana).isOk()).toBe(true);
    expect(checkEditable({ role: "admin" }).isOk()).toBe(true);
    expect(checkEditable(boss).unwrapErr().code).toBe("SUPER_ADMIN_LOCKED");
  });

  test("nobody deletes the super admin or themselves", () => {
    expect(checkDeletable(ana, "luis").isOk()).toBe(true);
    expect(checkDeletable(ana, "ana").unwrapErr().code).toBe("CANNOT_DELETE_SELF");
    expect(checkDeletable(boss, "luis").unwrapErr().code).toBe("SUPER_ADMIN_LOCKED");
    expect(checkDeletable(boss, "boss").unwrapErr().code).toBe("SUPER_ADMIN_LOCKED");
  });

  test("you can change other people's role, not your own", () => {
    expect(checkRoleChange(ana, "admin", "luis").isOk()).toBe(true);
    expect(checkRoleChange(ana, "admin", "ana").unwrapErr().code).toBe("CANNOT_CHANGE_OWN_ROLE");
    expect(checkRoleChange(ana, "seller", "ana").isOk()).toBe(true);
    expect(checkRoleChange(ana, undefined, "ana").isOk()).toBe(true);
  });
});
