import { expect, mock, test } from "bun:test";
import { Ok } from "oxide.ts";

import type { Email, InlineImage, Mailer } from "@/infrastructure/email/mailer.js";
import { orderLink, orderQrImage } from "../emails/order-qr.js";
import { RECEIPT_IMAGES, renderReceiptEmail } from "../emails/receipt-email.js";
import type { OrderDetail } from "../entities/order.js";
import { emailReceipt } from "../usecases/send-receipt.js";

const orderId = "01a26bf1-0c18-76ef-bb39-3019c3b3296e";

test("the QR opens the order in the web app", () => {
  expect(orderLink(orderId, "https://pedidos.currucucu.com.mx/")).toBe(
    `https://pedidos.currucucu.com.mx/orders/${orderId}`,
  );
  expect(orderLink(orderId, "")).toBe(`http://localhost:5173/orders/${orderId}`);
});

test("draws the QR as a PNG for the email", async () => {
  const image = await orderQrImage(orderLink(orderId, "https://pedidos.example"));
  expect(image.contentId).toBe(RECEIPT_IMAGES.orderQr);
  expect(image.contentType).toBe("image/png");
  // Firma de un PNG.
  expect([...image.content.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
});

const order: OrderDetail = {
  id: orderId,
  customer: { name: "María", phone: null, email: "maria@correo.com" },
  notes: null,
  branch: { id: "b1", name: "Centro" },
  status: "captured",
  paymentStatus: "no_advance",
  subtotal: 100000,
  discount: 0,
  total: 100000,
  paid: 0,
  balance: 100000,
  takenBy: { id: "u1", firstName: "Ana", lastName: "López", userName: "ana" },
  deliveredBy: null,
  deliveryDate: new Date("2026-12-24T23:00:00.000Z"),
  createdAt: new Date("2026-12-12T18:00:00.000Z"),
  items: [],
  payments: [],
};

test("the email shows the QR block only when the QR goes with it", () => {
  const timeZone = "America/Mexico_City";
  expect(renderReceiptEmail(order, { timeZone, withQr: true }).html).toContain(
    `src="cid:${RECEIPT_IMAGES.orderQr}"`,
  );
  expect(renderReceiptEmail(order, { timeZone }).html).not.toContain(RECEIPT_IMAGES.orderQr);
});

function fakeMailer() {
  const send = mock(async (_email: Email) => Ok({ id: "email-1" }));
  return { mailer: { send } satisfies Mailer, send };
}

const qrImage: InlineImage = {
  contentId: RECEIPT_IMAGES.orderQr,
  filename: "pedido-qr.png",
  contentType: "image/png",
  content: new Uint8Array([1]),
};

test("sends the order's QR with the receipt", async () => {
  const { mailer, send } = fakeMailer();
  const orderQr = mock(async (_id: string) => qrImage);

  await emailReceipt(order, "maria@correo.com", {
    mailer,
    images: async () => [],
    timeZone: "America/Mexico_City",
    orderQr,
  });

  expect(orderQr).toHaveBeenCalledWith(orderId);
  const email = send.mock.calls[0]![0];
  expect(email.inlineImages).toEqual([qrImage]);
  expect(email.html).toContain(`cid:${RECEIPT_IMAGES.orderQr}`);
});

test("without the QR the receipt still goes out", async () => {
  const { mailer, send } = fakeMailer();
  const errorLog = mock(() => {});
  const original = console.error;
  console.error = errorLog;
  try {
    const result = await emailReceipt(order, "maria@correo.com", {
      mailer,
      images: async () => [],
      timeZone: "America/Mexico_City",
      orderQr: async () => {
        throw new Error("no QR");
      },
    });
    expect(result.isOk()).toBe(true);
  } finally {
    console.error = original;
  }
  const email = send.mock.calls[0]![0];
  expect(email.inlineImages).toEqual([]);
  expect(email.html).not.toContain(RECEIPT_IMAGES.orderQr);
  expect(errorLog).toHaveBeenCalled();
});
