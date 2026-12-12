import type {
  AddPaymentMethod,
  OrderSummaryPaymentStatus,
  OrderSummaryStatus,
} from "@/api/generated/models";

export const PAYMENT_METHOD_LABELS: Record<AddPaymentMethod, string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  debit_card: "Tarjeta de débito",
  credit_card: "Tarjeta de crédito",
};

export const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABELS) as AddPaymentMethod[];

export const ORDER_STATUS_LABELS: Record<OrderSummaryStatus, string> = {
  captured: "Capturado",
  in_preparation: "En preparación",
  delivered: "Entregado",
};

/** Para las pestañas del listado. */
export const ORDER_STATUS_PLURALS: Record<OrderSummaryStatus, string> = {
  captured: "Capturados",
  in_preparation: "En preparación",
  delivered: "Entregados",
};

export const ORDER_STATUSES = Object.keys(ORDER_STATUS_LABELS) as OrderSummaryStatus[];

export const PAYMENT_STATUS_LABELS: Record<OrderSummaryPaymentStatus, string> = {
  no_advance: "Sin anticipo",
  pending_balance: "Saldo pendiente",
  paid: "Pagado",
};

export const PAYMENT_STATUSES = Object.keys(PAYMENT_STATUS_LABELS) as OrderSummaryPaymentStatus[];
