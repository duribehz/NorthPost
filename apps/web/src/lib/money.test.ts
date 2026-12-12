import { describe, expect, test } from "bun:test";

import { centsToInput, formatMoney, parseMoneyToCents } from "./money";

describe("parseMoneyToCents", () => {
  test.each([
    ["1850", 185000],
    ["1850.5", 185050],
    ["1850.50", 185050],
    ["$1,850.00", 185000],
    [" 0.99 ", 99],
    ["0", 0],
    ["12.", 1200],
  ])("%p → %p", (input, cents) => {
    expect(parseMoneyToCents(input)).toBe(cents);
  });

  test.each(["", "abc", "-5", "1.234", "1e3", "1234567890"])("rechaza %p", (input) => {
    expect(parseMoneyToCents(input)).toBeNull();
  });
});

test("formatea y vuelve a texto editable", () => {
  expect(formatMoney(185000).replace(/ /g, " ")).toBe("$1,850.00");
  expect(centsToInput(185050)).toBe("1850.50");
});
