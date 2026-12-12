import type { OrderDetail } from "@/api/generated/models";

const dayFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function receiptDay(iso: string) {
  return dayFormatter.format(new Date(iso));
}

/** El primer pago es el anticipo; los demás, pagos. */
export function paymentLabel(index: number) {
  return index === 0 ? "Anticipo" : "Pago";
}

/** Fecha del último pago, que es cuando quedó pagado; undefined si aún debe. */
export function paidOn(order: Pick<OrderDetail, "balance" | "payments">) {
  if (order.balance > 0 || order.payments.length === 0) return undefined;
  return order.payments
    .map((payment) => payment.paidAt)
    .toSorted()
    .at(-1);
}

/** "recibo-maria-gonzalez-24-12-2026": sin acentos ni espacios, para que sirva en cualquier lado. */
export function receiptFileName(order: Pick<OrderDetail, "customer" | "deliveryDate">) {
  const name = order.customer.name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const day = receiptDay(order.deliveryDate).replaceAll("/", "-");
  return ["recibo", name || "pedido", day].join("-");
}
