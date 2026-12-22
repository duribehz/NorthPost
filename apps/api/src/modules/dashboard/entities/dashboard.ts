import { Err, Ok, type Result } from "oxide.ts";

import type { OrderStatus } from "@/modules/orders/entities/order.js";

// Days are calendar days where the business is ("YYYY-MM-DD"), and the period goes by delivery
// date. Money is in integer cents and quantities in thousandths of a kilo, like orders.

/** The longest period the dashboard adds up at once, about a season. */
export const MAX_PERIOD_DAYS = 92;

export type DashboardFilters = { from: string; to: string; branchId?: string };

export type DashboardTotals = {
  orders: number;
  delivered: number;
  sales: number;
  paymentsCount: number;
  paidAmount: number;
  ordersWithBalance: number;
  balanceAmount: number;
};

export type DayCount = { day: string; orders: number };

export type TopItem = { itemId: string; name: string; quantity: number };

export type DashboardSummary = {
  totals: DashboardTotals;
  byDay: DayCount[];
  statusCounts: Record<OrderStatus, number>;
  topItems: TopItem[];
};

/** How many orders ask for an item in one same quantity, e.g. 5 orders of 4 kg. */
export type ProductionSize = { quantity: number; orders: number };

export type ProductionLine = {
  itemId: string;
  name: string;
  quantity: number;
  orders: number;
  firstDelivery: Date;
  /** The orders split by the quantity each one asks for, smallest first. */
  sizes: ProductionSize[];
};

/** One row per item and quantity ordered, as the database groups them. */
export type ProductionSizeRow = {
  itemId: string;
  name: string;
  quantity: number;
  orders: number;
  firstDelivery: Date;
};

/**
 * Folds the rows per item and quantity into one line per item, earliest delivery first. An
 * order has each item once, so an item's orders are the sum of its sizes' orders.
 */
export function groupProduction(rows: ProductionSizeRow[]): ProductionLine[] {
  const lines = new Map<string, ProductionLine>();
  for (const row of rows) {
    const line = lines.get(row.itemId) ?? {
      itemId: row.itemId,
      name: row.name,
      quantity: 0,
      orders: 0,
      firstDelivery: row.firstDelivery,
      sizes: [],
    };
    line.quantity += row.quantity * row.orders;
    line.orders += row.orders;
    if (row.firstDelivery < line.firstDelivery) line.firstDelivery = row.firstDelivery;
    line.sizes.push({ quantity: row.quantity, orders: row.orders });
    lines.set(row.itemId, line);
  }
  for (const line of lines.values()) line.sizes.sort((a, b) => a.quantity - b.quantity);
  return [...lines.values()].sort(
    (a, b) =>
      a.firstDelivery.getTime() - b.firstDelivery.getTime() || a.name.localeCompare(b.name, "es"),
  );
}

export class InvalidPeriodError extends Error {
  readonly code = "INVALID_PERIOD";
  readonly kind = "invalid";
  constructor() {
    super(`The period must end on or after its start and last at most ${MAX_PERIOD_DAYS} days`);
  }
}

const DAY_MS = 86_400_000;

function dayNumber(day: string) {
  return Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
}

/** Every day from `from` to `to`, both included. */
export function daysBetween(from: string, to: string) {
  const days: string[] = [];
  for (let time = dayNumber(from); time <= dayNumber(to); time += DAY_MS) {
    days.push(new Date(time).toISOString().slice(0, 10));
  }
  return days;
}

export function checkPeriod(from: string, to: string): Result<void, InvalidPeriodError> {
  const length = (dayNumber(to) - dayNumber(from)) / DAY_MS + 1;
  return length >= 1 && length <= MAX_PERIOD_DAYS ? Ok(undefined) : Err(new InvalidPeriodError());
}

/** One entry per day of the period, with zero for days without deliveries. */
export function fillDays(from: string, to: string, counts: DayCount[]): DayCount[] {
  const byDay = new Map(counts.map((count) => [count.day, count.orders]));
  return daysBetween(from, to).map((day) => ({ day, orders: byDay.get(day) ?? 0 }));
}
