import { describe, expect, test } from "bun:test";

import type { OrderDetail } from "@/api/generated/models";
import { draftChanges, draftFromOrder, emptyDraft, validateDraft } from "./order-draft";

const person = { id: "u1", firstName: "Ana", lastName: "Ruiz", userName: "ana" };
const order: OrderDetail = {
  id: "o1",
  customer: { name: "María", phone: "55 1234 5678", email: null },
  notes: null,
  branch: { id: "b1", name: "Centro" },
  status: "captured",
  paymentStatus: "pending_balance",
  subtotal: 290000,
  discount: 25000,
  total: 265000,
  paid: 100000,
  balance: 165000,
  takenBy: person,
  deliveredBy: null,
  deliveryDate: new Date(2026, 11, 24, 18, 30).toISOString(),
  createdAt: new Date(2026, 11, 12).toISOString(),
  items: [
    {
      id: "l1",
      item: { id: "i1", name: "Pavo" },
      quantity: 1000,
      unitPrice: 185000,
      total: 185000,
    },
    {
      id: "l2",
      item: { id: "i2", name: "Pierna" },
      quantity: 1000,
      unitPrice: 105000,
      total: 105000,
    },
  ],
  payments: [],
};

describe("draftFromOrder", () => {
  test("carga el pedido como está, con el descuento en pesos", () => {
    const draft = draftFromOrder(order);
    expect(draft).toMatchObject({
      customerName: "María",
      customerPhone: "55 1234 5678",
      customerEmail: "",
      notes: "",
      branchId: "b1",
      time: "18:30",
      discountMode: "amount",
      discountInput: "250.00",
    });
    expect(draft.date!.getDate()).toBe(24);
    expect(draft.lines).toEqual([
      { itemId: "i1", name: "Pavo", unitPrice: 185000, quantity: 1000 },
      { itemId: "i2", name: "Pierna", unitPrice: 105000, quantity: 1000 },
    ]);
  });
});

describe("draftChanges", () => {
  const initial = draftFromOrder(order);

  test("sin cambios no manda nada", () => {
    expect(draftChanges(initial, { ...initial })).toEqual({});
    // Escribir lo mismo de otra forma tampoco es un cambio.
    expect(
      draftChanges(initial, { ...initial, customerName: " María ", discountInput: "250" }),
    ).toEqual({});
    expect(draftChanges(initial, { ...initial, lines: initial.lines.toReversed() })).toEqual({});
  });

  test("manda solo los campos del cliente que cambiaron; vacío los borra", () => {
    expect(draftChanges(initial, { ...initial, customerPhone: "", notes: " Sin nuez " })).toEqual({
      customer: { phone: "" },
      notes: "Sin nuez",
    });
  });

  test("detecta cambios de entrega, sucursal, descuento y platillos", () => {
    const changes = draftChanges(initial, {
      ...initial,
      branchId: "b2",
      time: "19:00",
      discountMode: "percent",
      discountInput: "10",
      lines: [{ ...initial.lines[0]!, quantity: 2500 }],
    });
    expect(changes).toEqual({
      branchId: "b2",
      deliveryDate: new Date(2026, 11, 24, 19, 0).toISOString(),
      discount: 46250,
      items: [{ itemId: "i1", quantity: 2500 }],
    });
  });
});

test("valida lo obligatorio", () => {
  expect(Object.keys(validateDraft(emptyDraft())).toSorted()).toEqual([
    "branchId",
    "customerName",
    "date",
    "lines",
    "time",
  ]);
  const draft = draftFromOrder(order);
  expect(validateDraft(draft)).toEqual({});
  expect(validateDraft({ ...draft, customerEmail: "no" }).customerEmail).toBeDefined();
  expect(validateDraft({ ...draft, discountInput: "999999" }).discount).toBe(
    "El descuento no puede ser mayor que el subtotal.",
  );
});
