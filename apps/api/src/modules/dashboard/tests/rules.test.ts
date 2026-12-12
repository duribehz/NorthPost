import { expect, test } from "bun:test";

import { checkPeriod, daysBetween, fillDays, MAX_PERIOD_DAYS } from "../entities/dashboard.js";

test("lists every day of the period, across months", () => {
  expect(daysBetween("2026-11-29", "2026-12-02")).toEqual([
    "2026-11-29",
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
  ]);
  expect(daysBetween("2026-12-24", "2026-12-24")).toEqual(["2026-12-24"]);
});

test("a period ends on or after it starts and lasts at most a season", () => {
  expect(checkPeriod("2026-12-01", "2026-12-24").isOk()).toBe(true);
  expect(checkPeriod("2026-12-24", "2026-12-24").isOk()).toBe(true);
  expect(checkPeriod("2026-12-24", "2026-12-01").unwrapErr().code).toBe("INVALID_PERIOD");
  expect(checkPeriod("2026-10-01", "2026-12-31").isOk()).toBe(MAX_PERIOD_DAYS >= 92);
  expect(checkPeriod("2026-01-01", "2026-12-31").isErr()).toBe(true);
});

test("days without deliveries count as zero", () => {
  expect(
    fillDays("2026-12-22", "2026-12-24", [
      { day: "2026-12-22", orders: 3 },
      { day: "2026-12-24", orders: 5 },
    ]),
  ).toEqual([
    { day: "2026-12-22", orders: 3 },
    { day: "2026-12-23", orders: 0 },
    { day: "2026-12-24", orders: 5 },
  ]);
});
