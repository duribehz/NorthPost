import { createHash, randomBytes } from "node:crypto";

/** A new opaque session token: what the session cookie carries. */
export function generateSessionToken() {
  return randomBytes(32).toString("base64url");
}

/** Only this hash of a session token is stored, so a leaked table cannot sign anyone in. */
export function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
