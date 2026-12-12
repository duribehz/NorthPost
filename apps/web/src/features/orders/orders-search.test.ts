import { expect, test } from "bun:test";

import { deliveryRange, parseOrdersSearch, toDayString } from "./orders-search";

test("conserva los filtros válidos", () => {
  expect(
    parseOrdersSearch({
      q: " María ",
      status: "captured",
      branch: "b1",
      payment: "no_advance",
      from: "2026-12-20",
      to: "2026-12-24",
      page: 3,
    }),
  ).toEqual({
    q: "María",
    status: "captured",
    branch: "b1",
    payment: "no_advance",
    from: "2026-12-20",
    to: "2026-12-24",
    page: 3,
  });
});

test("descarta lo que no es válido", () => {
  expect(
    parseOrdersSearch({ q: "  ", status: "lost", payment: 1, from: "mañana", page: "0" }),
  ).toEqual({
    q: undefined,
    status: undefined,
    branch: undefined,
    payment: undefined,
    from: undefined,
    to: undefined,
    page: undefined,
  });
  expect(parseOrdersSearch({ page: 1 }).page).toBeUndefined();
  expect(parseOrdersSearch({ page: 2.5 }).page).toBeUndefined();
});

test("el rango cubre los días completos en hora local", () => {
  const { deliveryFrom, deliveryTo } = deliveryRange("2026-12-20", "2026-12-24");
  const from = new Date(deliveryFrom!);
  const to = new Date(deliveryTo!);
  expect(toDayString(from)).toBe("2026-12-20");
  expect([from.getHours(), from.getMinutes()]).toEqual([0, 0]);
  expect(toDayString(to)).toBe("2026-12-24");
  expect([to.getHours(), to.getMinutes()]).toEqual([23, 59]);
  expect(deliveryRange()).toEqual({ deliveryFrom: undefined, deliveryTo: undefined });
});
