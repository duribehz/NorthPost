import { describe, expect, test } from "bun:test";

import { escapeHtml, RECEIPT_IMAGES, renderReceiptEmail } from "../emails/receipt-email.js";
import type { OrderDetail } from "../entities/order.js";

const person = { id: "u1", firstName: "Ana", lastName: "López", userName: "ana" };

const order: OrderDetail = {
  id: "o1",
  customer: { name: "María <b>González</b>", phone: null, email: "maria@correo.com" },
  notes: null,
  branch: { id: "b1", name: "Centro" },
  status: "captured",
  paymentStatus: "pending_balance",
  subtotal: 340000,
  discount: 15000,
  total: 325000,
  paid: 100000,
  balance: 225000,
  takenBy: person,
  deliveredBy: null,
  // 24/12/2026 17:00 en Ciudad de México (UTC-6).
  deliveryDate: new Date("2026-12-24T23:00:00.000Z"),
  createdAt: new Date("2026-12-12T18:00:00.000Z"),
  items: [
    {
      id: "l1",
      item: { id: "i1", name: "Bacalao" },
      quantity: 2500,
      unitPrice: 113500,
      total: 283750,
    },
    {
      id: "l2",
      item: { id: "i2", name: "Romeritos" },
      quantity: 750,
      unitPrice: 75000,
      total: 56250,
    },
  ],
  payments: [
    { id: "p1", method: "cash", amount: 50000, paidAt: new Date("2026-12-05T18:00:00.000Z") },
    { id: "p2", method: "debit_card", amount: 50000, paidAt: new Date("2026-12-11T18:00:00.000Z") },
  ],
};

describe("renderReceiptEmail", () => {
  const { subject, html, text } = renderReceiptEmail(order, { timeZone: "America/Mexico_City" });

  test("has the receipt's details in the business's time zone", () => {
    expect(subject).toBe("Tu recibo de Currucucú · entrega 24/12/2026");
    for (const part of [
      "Comprobante de pedido",
      "Sucursal: Centro · Atendió: Ana López",
      "Entrega: 24/12/2026 · Recoger en sucursal a las 17:00",
      "2.5 kg × $1,135.00",
      "0.75 kg × $750.00",
      "$2,837.50",
      "−$150.00",
      "$3,250.00",
      "Anticipo · 05/12/2026",
      "Pago · 11/12/2026",
      "$2,250.00",
      "¡Gracias por tu pedido!",
    ]) {
      expect(html).toContain(part);
      expect(text).toContain(part);
    }
  });

  test("shows the logos as inline images", () => {
    expect(html).toContain(`src="cid:${RECEIPT_IMAGES.brandLogo}"`);
    expect(html).toContain(`src="cid:${RECEIPT_IMAGES.appMark}"`);
  });

  test("escapes what people typed, so it can't add HTML to the email", () => {
    expect(html).not.toContain("<b>González</b>");
    expect(html).toContain("María &lt;b&gt;González&lt;/b&gt;");
    expect(text).toContain("Cliente: María <b>González</b>");
  });

  test("leaves out the discount when there is none", () => {
    const plain = renderReceiptEmail(
      { ...order, discount: 0 },
      { timeZone: "America/Mexico_City" },
    );
    expect(plain.html).not.toContain("Descuento");
    expect(plain.text).not.toContain("Descuento");
  });
});

test("escapeHtml covers the characters that matter in HTML", () => {
  expect(escapeHtml(`<a href="x" onclick='y'>&</a>`)).toBe(
    "&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;",
  );
});
