export function hashPassword(password: string) {
  return Bun.password.hash(password, { algorithm: "argon2id" });
}

/** Whether `password` matches the stored hash. */
export function verifyPassword(password: string, storedHash: string) {
  return Bun.password.verify(password, storedHash);
}

let decoyHash: Promise<string> | undefined;

/** A hash of a random password, made once, to check against when a user doesn't exist. */
export function decoyPasswordHash() {
  decoyHash ??= hashPassword(crypto.randomUUID());
  return decoyHash;
}
