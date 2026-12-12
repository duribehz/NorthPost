import { describe, expect, test } from "bun:test";

import { hashPassword, verifyPassword } from "./password.js";

describe("passwords", () => {
  test("hashes with argon2id and verifies", async () => {
    const hash = await hashPassword("long-password-123");

    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword("long-password-123", hash)).toBe(true);
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });
});
