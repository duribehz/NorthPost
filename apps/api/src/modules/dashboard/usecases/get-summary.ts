import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import { moneyCentsSchema, storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import { ORDER_STATUSES } from "@/modules/orders/entities/order.js";
import {
  checkPeriod,
  fillDays,
  type DashboardSummary,
  type InvalidPeriodError,
} from "../entities/dashboard.js";
import type { DashboardRepo } from "../interfaces/dashboard-repo.js";

const day = (name: string, description: string) =>
  z.iso.date().openapi({ param: { name, in: "query" }, description, example: "2026-12-24" });

export const SummaryQuery = z.object({
  from: day("from", "First delivery day of the period."),
  to: day("to", "Last delivery day of the period, included."),
  branchId: z
    .uuid()
    .optional()
    .openapi({ param: { name: "branchId", in: "query" } }),
});

export type SummaryQuery = z.infer<typeof SummaryQuery>;

export const DashboardSummaryResponse = z
  .object({
    totals: z.object({
      orders: z.number().int(),
      delivered: z.number().int(),
      sales: moneyCentsSchema,
      paymentsCount: z.number().int(),
      paidAmount: moneyCentsSchema,
      ordersWithBalance: z.number().int(),
      balanceAmount: moneyCentsSchema,
    }),
    byDay: z.array(z.object({ day: z.iso.date(), orders: z.number().int() })),
    statusCounts: z.object(
      Object.fromEntries(ORDER_STATUSES.map((status) => [status, z.number().int()])) as Record<
        (typeof ORDER_STATUSES)[number],
        z.ZodNumber
      >,
    ),
    topItems: z.array(
      z.object({ itemId: z.uuid(), name: z.string(), quantity: storedQuantitySchema }),
    ),
  })
  .openapi("DashboardSummary");

/** The season at a glance: orders, sales, payments and best sellers in a period. */
export async function getSummaryUseCase(
  query: SummaryQuery,
  deps: { dashboardRepo: DashboardRepo; timeZone: string },
): Promise<Result<DashboardSummary, InvalidPeriodError>> {
  const period = checkPeriod(query.from, query.to);
  if (period.isErr()) return Err(period.unwrapErr());
  const summary = await deps.dashboardRepo.summary(query, deps.timeZone);
  return Ok({ ...summary, byDay: fillDays(query.from, query.to, summary.byDay) });
}
