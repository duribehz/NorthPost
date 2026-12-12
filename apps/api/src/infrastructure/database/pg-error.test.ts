import { describe, expect, test } from "bun:test";

import { isPgError, PG_FOREIGN_KEY_VIOLATION, PG_UNIQUE_VIOLATION } from "./pg-error.js";

describe("isPgError", () => {
  test("finds the code on the driver error", () => {
    expect(isPgError({ code: PG_UNIQUE_VIOLATION }, PG_UNIQUE_VIOLATION)).toBe(true);
  });

  test("finds the code on the cause of a wrapped error", () => {
    const wrapped = new Error("Failed query", { cause: { code: PG_FOREIGN_KEY_VIOLATION } });
    expect(isPgError(wrapped, PG_FOREIGN_KEY_VIOLATION)).toBe(true);
  });

  test("rejects other codes and non-errors", () => {
    expect(isPgError(new Error("x", { cause: { code: "42P01" } }), PG_UNIQUE_VIOLATION)).toBe(
      false,
    );
    expect(isPgError(undefined, PG_UNIQUE_VIOLATION)).toBe(false);
  });
});
