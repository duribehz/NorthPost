import { expect, test } from "bun:test";

import { formatSize, formatSizes } from "./production-sizes";

test("describe cuántos pedidos hay de cada cantidad", () => {
  expect(formatSize({ quantity: 4000, orders: 5 })).toBe("5 de 4 kg");
  expect(formatSize({ quantity: 1500, orders: 1 })).toBe("1 de 1.5 kg");
  expect(
    formatSizes([
      { quantity: 1000, orders: 7 },
      { quantity: 4000, orders: 3 },
      { quantity: 5000, orders: 1 },
    ]),
  ).toBe("7 de 1 kg, 3 de 4 kg, 1 de 5 kg");
  expect(formatSizes([])).toBe("");
});
