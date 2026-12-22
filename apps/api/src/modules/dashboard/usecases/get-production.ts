import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import { storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import {
  checkPeriod,
  type InvalidPeriodError,
  type ProductionLine,
} from "../entities/dashboard.js";
import type { DashboardRepo } from "../interfaces/dashboard-repo.js";
import { SummaryQuery } from "./get-summary.js";

/** The same period and branch as the summary. */
export const ProductionQuery = SummaryQuery;

export type ProductionQuery = z.infer<typeof ProductionQuery>;

export const ProductionLineResponse = z
  .object({
    itemId: z.uuid(),
    name: z.string(),
    quantity: storedQuantitySchema,
    orders: z.number().int().describe("Orders that have this item."),
    firstDelivery: z.iso.datetime().describe("The earliest delivery that needs it."),
    sizes: z
      .array(
        z.object({
          quantity: storedQuantitySchema,
          orders: z.number().int().describe("Orders that ask for exactly this quantity."),
        }),
      )
      .describe("The orders split by the quantity each one asks for, smallest first."),
  })
  .openapi("ProductionLine");

export function toProductionLineResponse(line: ProductionLine) {
  return { ...line, firstDelivery: line.firstDelivery.toISOString() };
}

/** What the kitchen cooks for a period's deliveries, item by item, earliest first. */
export async function getProductionUseCase(
  query: ProductionQuery,
  deps: { dashboardRepo: DashboardRepo; timeZone: string },
): Promise<Result<ProductionLine[], InvalidPeriodError>> {
  const period = checkPeriod(query.from, query.to);
  if (period.isErr()) return Err(period.unwrapErr());
  return Ok(await deps.dashboardRepo.production(query, deps.timeZone));
}
