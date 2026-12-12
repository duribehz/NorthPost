import { expect, test } from "bun:test";

import { orderIdFromQr, orderUrl } from "./order-link";

const id = "01a26bf1-0c18-76ef-bb39-3019c3b3296e";

test("the receipt's QR opens the order detail", () => {
  expect(orderUrl(id, "https://pedidos.example")).toBe(`https://pedidos.example/orders/${id}`);
});

test("reads the order from the receipt's QR", () => {
  expect(orderIdFromQr(`https://pedidos.example/orders/${id}`)).toBe(id);
  expect(orderIdFromQr(`http://localhost:5173/orders/${id.toUpperCase()}?x=1`)).toBe(id);
  expect(orderIdFromQr(` ${id} `)).toBe(id);
});

test("anything else is not an order", () => {
  expect(orderIdFromQr("https://example.com")).toBeUndefined();
  expect(orderIdFromQr(`https://pedidos.example/orders/${id}x`)).toBeUndefined();
  expect(orderIdFromQr("https://pedidos.example/orders/new")).toBeUndefined();
  expect(orderIdFromQr("hola")).toBeUndefined();
});
