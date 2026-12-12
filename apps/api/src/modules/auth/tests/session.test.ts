import { describe, expect, test } from "bun:test";

import {
  SESSION_LIFETIME_MS,
  SESSION_RENEW_WHEN_LEFT_MS,
  SESSION_TOUCH_INTERVAL_MS,
  sessionRefresh,
} from "../entities/session.js";

const now = new Date("2026-11-01T12:00:00.000Z");
const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);

describe("sessionRefresh", () => {
  test("changes nothing for a session used recently and far from expiring", () => {
    const refresh = sessionRefresh(
      { expiresAt: at(SESSION_LIFETIME_MS / 2), lastUsedAt: at(-SESSION_TOUCH_INTERVAL_MS / 2) },
      now,
    );
    expect(refresh).toEqual({ touch: false });
  });

  test("records the use of a session not used for a while", () => {
    const refresh = sessionRefresh(
      { expiresAt: at(SESSION_LIFETIME_MS / 2), lastUsedAt: at(-SESSION_TOUCH_INTERVAL_MS - 1) },
      now,
    );
    expect(refresh).toEqual({ touch: true, renewedExpiresAt: undefined });
  });

  test("renews a session close to expiring for a full lifetime", () => {
    const refresh = sessionRefresh(
      { expiresAt: at(SESSION_RENEW_WHEN_LEFT_MS - 1), lastUsedAt: now },
      now,
    );
    expect(refresh).toEqual({ touch: true, renewedExpiresAt: at(SESSION_LIFETIME_MS) });
  });
});
