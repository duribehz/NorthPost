import { expect, test } from "bun:test";

import {
  checkPeriod,
  daysBetween,
  fillDays,
  groupProduction,
  MAX_PERIOD_DAYS,
} from "../entities/dashboard.js";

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

test("splits each item's orders by the quantity they ask for", () => {
  const early = new Date("2026-12-24T14:00:00.000Z");
  const late = new Date("2026-12-24T18:00:00.000Z");
  const lasagna = { itemId: "a", name: "Lasaña" };
  const loin = { itemId: "b", name: "Lomo de cerdo mechado" };

  expect(
    groupProduction([
      { ...loin, quantity: 4000, orders: 3, firstDelivery: late },
      { ...lasagna, quantity: 4000, orders: 5, firstDelivery: late },
      { ...loin, quantity: 1000, orders: 7, firstDelivery: late },
      { ...lasagna, quantity: 2000, orders: 2, firstDelivery: early },
      { ...loin, quantity: 5000, orders: 1, firstDelivery: late },
    ]),
  ).toEqual([
    {
      ...lasagna,
      quantity: 24000,
      orders: 7,
      firstDelivery: early,
      sizes: [
        { quantity: 2000, orders: 2 },
        { quantity: 4000, orders: 5 },
      ],
    },
    {
      ...loin,
      quantity: 24000,
      orders: 11,
      firstDelivery: late,
      sizes: [
        { quantity: 1000, orders: 7 },
        { quantity: 4000, orders: 3 },
        { quantity: 5000, orders: 1 },
      ],
    },
  ]);
  expect(groupProduction([])).toEqual([]);
});
