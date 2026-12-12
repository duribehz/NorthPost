import { describe, expect, test } from "bun:test";
import { Err, Ok } from "oxide.ts";

import type { Executor } from "./client.js";
import { inTransactionResult } from "./transaction.js";

/** A connection whose transactions record whether they committed or rolled back. */
function fakeConnection() {
  const outcomes: string[] = [];
  const conn = {
    async transaction<T>(work: (tx: unknown) => Promise<T>) {
      try {
        const value = await work(conn);
        outcomes.push("commit");
        return value;
      } catch (error) {
        outcomes.push("rollback");
        throw error;
      }
    },
  };
  return { conn: conn as unknown as Executor, outcomes };
}

describe("inTransactionResult", () => {
  test("commits an Ok", async () => {
    const { conn, outcomes } = fakeConnection();
    const result = await inTransactionResult(conn, async () => Ok(1));

    expect(result.unwrap()).toBe(1);
    expect(outcomes).toEqual(["commit"]);
  });

  test("rolls back an Err and returns it", async () => {
    const { conn, outcomes } = fakeConnection();
    const result = await inTransactionResult(conn, async () => Err("refused"));

    expect(result.unwrapErr()).toBe("refused");
    expect(outcomes).toEqual(["rollback"]);
  });

  test("rolls back both levels when a nested transaction refuses", async () => {
    const { conn, outcomes } = fakeConnection();
    const result = await inTransactionResult(conn, async (tx) => {
      const inner = await inTransactionResult(tx, async () => Err("inner"));
      return inner.isErr() ? inner : Ok(1);
    });

    expect(result.unwrapErr()).toBe("inner");
    expect(outcomes).toEqual(["rollback", "rollback"]);
  });
});
