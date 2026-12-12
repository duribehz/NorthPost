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

export type ProductionLine = {
  itemId: string;
  name: string;
  quantity: number;
  orders: number;
  firstDelivery: Date;
};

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
