import type { DashboardFilters, DashboardSummary, ProductionLine } from "../entities/dashboard.js";

export interface DashboardRepo {
  /** Totals for orders delivered in the period; `byDay` only has days with orders. */
  summary(filters: DashboardFilters, timeZone: string): Promise<DashboardSummary>;
  /** What to cook for the orders delivered on `day`, item by item. */
  production(
    filters: { day: string; branchId?: string },
    timeZone: string,
  ): Promise<ProductionLine[]>;
}
