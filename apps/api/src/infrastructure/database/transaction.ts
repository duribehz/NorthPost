import { Err, type Result } from "oxide.ts";

import type { Executor } from "./client.js";

/** Runs `work` in a transaction, or inside the one `conn` already is. */
export function inTransaction<T>(conn: Executor, work: (conn: Executor) => Promise<T>) {
  if ("transaction" in conn) return conn.transaction(work);
  return work(conn);
}

/** Carries a refused result out of a transaction so that the transaction rolls back. */
class Refused<E> extends Error {
  constructor(readonly error: E) {
    super("Transaction refused");
  }
}

/**
 * Like `inTransaction`, for work that answers with a Result: an Err undoes everything the work
 * wrote, as a thrown error would, and is then returned instead of thrown.
 */
export async function inTransactionResult<T, E>(
  conn: Executor,
  work: (conn: Executor) => Promise<Result<T, E>>,
): Promise<Result<T, E>> {
  try {
    return await inTransaction(conn, async (tx) => {
      const result = await work(tx);
      if (result.isErr()) throw new Refused(result.unwrapErr());
      return result;
    });
  } catch (error) {
    if (error instanceof Refused) return Err(error.error as E);
    throw error;
  }
}
