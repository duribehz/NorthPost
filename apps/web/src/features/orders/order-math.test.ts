import { describe, expect, test } from "bun:test";

import {
  deliveryInstant,
  discountCents,
  formatQuantity,
  lineTotal,
  parseQuantity,
  subtotalOf,
} from "./order-math";

const lines = [
  { itemId: "a", name: "Pavo", unitPrice: 185000, quantity: 2000 },
  { itemId: "b", name: "Pierna", unitPrice: 105000, quantity: 1000 },
];

test("subtotal suma precio por cantidad", () => {
  expect(subtotalOf(lines)).toBe(475000);
  expect(subtotalOf([])).toBe(0);
});

describe("discountCents", () => {
  test("vacío es sin descuento", () => {
    expect(discountCents(475000, "percent", "")).toBe(0);
    expect(discountCents(475000, "amount", "  ")).toBe(0);
  });

  test("porcentaje sobre el subtotal, redondeado al centavo", () => {
    expect(discountCents(510000, "percent", "5")).toBe(25500);
    expect(discountCents(510000, "percent", "5%")).toBe(25500);
    expect(discountCents(333, "percent", "10")).toBe(33);
    expect(discountCents(510000, "percent", "100")).toBe(510000);
  });

  test("monto en pesos", () => {
    expect(discountCents(510000, "amount", "250")).toBe(25000);
    expect(discountCents(510000, "amount", "$1,000.50")).toBe(100050);
  });

  test.each([
    ["percent", "101"],
    ["percent", "-5"],
    ["percent", "abc"],
    ["amount", "abc"],
  ] as const)("rechaza %s %p", (mode, input) => {
    expect(discountCents(510000, mode, input)).toBeNull();
  });
});

test("cantidad entre 1 y 99,999", () => {
  expect(parseQuantity("3")).toBe(3000);
  expect(parseQuantity("2.5")).toBe(2500);
  expect(parseQuantity("2,5")).toBe(2500);
  expect(parseQuantity("0.75")).toBe(750);
  expect(parseQuantity("1.")).toBe(1000);
  expect(parseQuantity("0.001")).toBe(1);
  expect(parseQuantity("0")).toBeNull();
  expect(parseQuantity("0.0001")).toBeNull();
  expect(parseQuantity("abc")).toBeNull();
  expect(parseQuantity("100000")).toBeNull();
});

test("las líneas se cobran por kilo y se redondean al centavo", () => {
  expect(lineTotal(2500, 113500)).toBe(283750);
  expect(lineTotal(333, 100)).toBe(33);
  expect(formatQuantity(2500)).toBe("2.5");
  expect(formatQuantity(750)).toBe("0.75");
  expect(formatQuantity(3000)).toBe("3");
});

test("une fecha y hora locales", () => {
  const iso = deliveryInstant(new Date(2026, 11, 24), "18:30");
  const instant = new Date(iso!);
  expect([instant.getFullYear(), instant.getMonth(), instant.getDate()]).toEqual([2026, 11, 24]);
  expect([instant.getHours(), instant.getMinutes()]).toEqual([18, 30]);
  expect(deliveryInstant(new Date(2026, 11, 24), "")).toBeNull();
});
