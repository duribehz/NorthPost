import type { OrderDetail, UpdateOrder } from "@/api/generated/models";
import { centsToInput } from "@/lib/money";
import {
  deliveryInstant,
  discountCents,
  subtotalOf,
  type DiscountMode,
  type DraftLine,
} from "./order-math";

/** Lo que se captura en el formulario de un pedido, tal como está escrito. */
export type OrderDraft = {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerAddress: string;
  lines: DraftLine[];
  notes: string;
  branchId: string;
  date: Date | undefined;
  /** "HH:mm". */
  time: string;
  discountMode: DiscountMode;
  discountInput: string;
};

export type DraftErrorKey =
  | "customerName"
  | "customerEmail"
  | "lines"
  | "branchId"
  | "date"
  | "time"
  | "discount";

export type DraftErrors = Partial<Record<DraftErrorKey, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function emptyDraft(): OrderDraft {
  return {
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    customerAddress: "",
    lines: [],
    notes: "",
    branchId: "",
    date: undefined,
    time: "",
    discountMode: "percent",
    discountInput: "",
  };
}

/** El borrador con lo que ya tiene el pedido; los platillos conservan el precio con que se pidieron. */
export function draftFromOrder(order: OrderDetail): OrderDraft {
  const delivery = new Date(order.deliveryDate);
  const day = new Date(delivery);
  day.setHours(0, 0, 0, 0);
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    customerName: order.customer.name,
    customerPhone: order.customer.phone ?? "",
    customerEmail: order.customer.email ?? "",
    customerAddress: order.customer.address ?? "",
    lines: order.items.map((line) => ({
      itemId: line.item.id,
      name: line.item.name,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
    })),
    notes: order.notes ?? "",
    branchId: order.branch.id,
    date: day,
    time: `${pad(delivery.getHours())}:${pad(delivery.getMinutes())}`,
    discountMode: "amount",
    discountInput: order.discount > 0 ? centsToInput(order.discount) : "",
  };
}

/** Subtotal, descuento (null si lo escrito no es válido) y total del borrador. */
export function draftTotals(draft: OrderDraft) {
  const subtotal = subtotalOf(draft.lines);
  const discount = discountCents(subtotal, draft.discountMode, draft.discountInput);
  return { subtotal, discount, total: subtotal - (discount ?? 0) };
}

export function validateDraft(draft: OrderDraft): DraftErrors {
  const errors: DraftErrors = {};
  const { subtotal, discount } = draftTotals(draft);
  if (!draft.customerName.trim()) errors.customerName = "Escribe el nombre del cliente.";
  if (draft.customerEmail.trim() && !EMAIL.test(draft.customerEmail.trim())) {
    errors.customerEmail = "Escribe un correo válido.";
  }
  if (draft.lines.length === 0) errors.lines = "Agrega al menos un platillo.";
  if (!draft.branchId) errors.branchId = "Elige la sucursal.";
  if (!draft.date) errors.date = "Elige la fecha.";
  if (!/^\d{2}:\d{2}$/.test(draft.time)) errors.time = "Escribe a qué hora pasa a recoger.";
  if (discount === null) {
    errors.discount =
      draft.discountMode === "percent"
        ? "Escribe un porcentaje de 0 a 100."
        : "Escribe un monto válido.";
  } else if (discount > subtotal) {
    errors.discount = "El descuento no puede ser mayor que el subtotal.";
  }
  return errors;
}

/**
 * Solo lo que cambió respecto a `initial`, listo para el PATCH. Vacío si no hay cambios.
 * Debe llamarse con un borrador ya validado.
 */
export function draftChanges(initial: OrderDraft, draft: OrderDraft): UpdateOrder {
  const changes: UpdateOrder = {};

  const customer: NonNullable<UpdateOrder["customer"]> = {};
  if (draft.customerName.trim() !== initial.customerName.trim()) {
    customer.name = draft.customerName.trim();
  }
  if (draft.customerPhone.trim() !== initial.customerPhone.trim()) {
    customer.phone = draft.customerPhone.trim();
  }
  if (draft.customerEmail.trim() !== initial.customerEmail.trim()) {
    customer.email = draft.customerEmail.trim();
  }
  if (draft.customerAddress.trim() !== initial.customerAddress.trim()) {
    customer.address = draft.customerAddress.trim();
  }
  if (Object.keys(customer).length > 0) changes.customer = customer;

  if (draft.notes.trim() !== initial.notes.trim()) changes.notes = draft.notes.trim();
  if (draft.branchId !== initial.branchId) changes.branchId = draft.branchId;

  const delivery = draft.date && deliveryInstant(draft.date, draft.time);
  const initialDelivery = initial.date && deliveryInstant(initial.date, initial.time);
  if (delivery && delivery !== initialDelivery) changes.deliveryDate = delivery;

  const discount = draftTotals(draft).discount;
  if (discount !== null && discount !== draftTotals(initial).discount) changes.discount = discount;

  const linesKey = (lines: DraftLine[]) =>
    lines
      .map((line) => `${line.itemId}:${line.quantity}`)
      .toSorted()
      .join(",");
  if (linesKey(draft.lines) !== linesKey(initial.lines)) {
    changes.items = draft.lines.map(({ itemId, quantity }) => ({ itemId, quantity }));
  }

  return changes;
}
