import { expect, test } from "bun:test";

import {
  defaultPeriod,
  parseDashboardSearch,
  percentOf,
  periodLength,
  resolvePeriod,
  resolveProductionPeriod,
} from "./dashboard-search";

const today = new Date(2026, 11, 12);

test("keeps only valid filters from the URL", () => {
  expect(
    parseDashboardSearch({ branch: " abc ", from: "2026-12-01", to: "24/12/2026", day: "x" }),
  ).toEqual({
    branch: "abc",
    from: "2026-12-01",
    to: undefined,
    day: undefined,
    kitchen: undefined,
  });
});

test("defaults to December of this year", () => {
  expect(defaultPeriod(today)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  expect(resolvePeriod({}, today)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
});

test("uses the URL period when it is valid", () => {
  expect(resolvePeriod({ from: "2026-12-18", to: "2026-12-24" }, today)).toEqual({
    from: "2026-12-18",
    to: "2026-12-24",
  });
  // Sin fin, o con el fin antes del inicio, es un solo día.
  expect(resolvePeriod({ from: "2026-12-24" }, today)).toEqual({
    from: "2026-12-24",
    to: "2026-12-24",
  });
  expect(resolvePeriod({ from: "2026-12-24", to: "2026-12-01" }, today).to).toBe("2026-12-24");
  // Demasiado largo para el API: vuelve a la temporada.
  expect(resolvePeriod({ from: "2026-01-01", to: "2026-12-31" }, today)).toEqual(
    defaultPeriod(today),
  );
});

test("counts the days of a period, both ends included", () => {
  expect(periodLength("2026-12-01", "2026-12-31")).toBe(31);
  expect(periodLength("2026-11-29", "2026-12-02")).toBe(4);
});

test("formats percentages like the design", () => {
  expect(percentOf(34, 128)).toBe("26.6%");
  expect(percentOf(6, 128)).toBe("4.7%");
  expect(percentOf(1, 4)).toBe("25%");
  expect(percentOf(3, 0)).toBe("0%");
});

test("production defaults to today and takes its own range from the URL", () => {
  expect(resolveProductionPeriod({}, today)).toEqual({ from: "2026-12-12", to: "2026-12-12" });
  expect(resolveProductionPeriod({ pfrom: "2026-12-23", pto: "2026-12-24" }, today)).toEqual({
    from: "2026-12-23",
    to: "2026-12-24",
  });
  expect(resolveProductionPeriod({ pfrom: "2026-12-24" }, today)).toEqual({
    from: "2026-12-24",
    to: "2026-12-24",
  });
});
