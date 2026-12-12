import type { OrderSummaryPaymentStatus, OrderSummaryStatus } from "@/api/generated/models";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "./labels";

/** Los filtros del listado, guardados en la URL para que sobrevivan al recargar o al regresar. */
export type OrdersSearch = {
  q?: string;
  status?: OrderSummaryStatus;
  branch?: string;
  payment?: OrderSummaryPaymentStatus;
  /** Día local "yyyy-mm-dd". */
  from?: string;
  to?: string;
  page?: number;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Acepta solo valores válidos; lo demás se descarta en lugar de romper la página. */
export function parseOrdersSearch(raw: Record<string, unknown>): OrdersSearch {
  const text = (value: unknown) =>
    typeof value === "string" && value.trim() ? value.trim().slice(0, 100) : undefined;
  const oneOf = <T extends string>(value: unknown, options: readonly T[]) =>
    options.includes(value as T) ? (value as T) : undefined;
  const day = (value: unknown) =>
    typeof value === "string" && DAY.test(value) && !Number.isNaN(Date.parse(value))
      ? value
      : undefined;
  const page = Number(raw.page);

  return {
    q: text(raw.q),
    status: oneOf(raw.status, ORDER_STATUSES),
    branch: text(raw.branch),
    payment: oneOf(raw.payment, PAYMENT_STATUSES),
    from: day(raw.from),
    to: day(raw.to),
    page: Number.isInteger(page) && page > 1 ? page : undefined,
  };
}

export function toDayString(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromDayString(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year!, month! - 1, date!);
}

/** Del inicio del primer día al último instante del último, en la zona del navegador. */
export function deliveryRange(from?: string, to?: string) {
  const end = to ? fromDayString(to) : undefined;
  end?.setHours(23, 59, 59, 999);
  return {
    deliveryFrom: from ? fromDayString(from).toISOString() : undefined,
    deliveryTo: end?.toISOString(),
  };
}
