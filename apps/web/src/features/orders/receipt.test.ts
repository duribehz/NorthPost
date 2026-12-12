import { expect, test } from "bun:test";

import { paidOn, paymentLabel, receiptFileName } from "./receipt";

test("el nombre del archivo no lleva acentos ni espacios", () => {
  expect(
    receiptFileName({
      customer: { name: "  María José Ñúñez ", phone: null, email: null },
      deliveryDate: new Date(2026, 11, 24, 18).toISOString(),
    }),
  ).toBe("recibo-maria-jose-nunez-24-12-2026");
  expect(
    receiptFileName({
      customer: { name: "¡¡!!", phone: null, email: null },
      deliveryDate: new Date(2026, 11, 24, 18).toISOString(),
    }),
  ).toBe("recibo-pedido-24-12-2026");
});

test("el primer pago es el anticipo", () => {
  expect([0, 1, 2].map(paymentLabel)).toEqual(["Anticipo", "Pago", "Pago"]);
});

test("pagado el día del último pago, solo si ya no debe", () => {
  const payments = [
    { paidAt: "2026-12-11T10:00:00.000Z" },
    { paidAt: "2026-12-05T10:00:00.000Z" },
  ] as never;
  expect(paidOn({ balance: 0, payments })).toBe("2026-12-11T10:00:00.000Z");
  expect(paidOn({ balance: 100, payments })).toBeUndefined();
  expect(paidOn({ balance: 0, payments: [] })).toBeUndefined();
});
