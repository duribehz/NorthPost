import { z } from "@hono/zod-openapi";

import { storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import type { ProductionLine } from "../entities/dashboard.js";
import type { DashboardRepo } from "../interfaces/dashboard-repo.js";

export const ProductionQuery = z.object({
  day: z.iso.date().openapi({ param: { name: "day", in: "query" }, example: "2026-12-24" }),
  branchId: z
    .uuid()
    .optional()
    .openapi({ param: { name: "branchId", in: "query" } }),
});

export type ProductionQuery = z.infer<typeof ProductionQuery>;

export const ProductionLineResponse = z
  .object({
    itemId: z.uuid(),
    name: z.string(),
    quantity: storedQuantitySchema,
    orders: z.number().int().describe("Orders that have this item."),
    firstDelivery: z.iso.datetime().describe("The earliest delivery that needs it."),
  })
  .openapi("ProductionLine");

export function toProductionLineResponse(line: ProductionLine) {
  return { ...line, firstDelivery: line.firstDelivery.toISOString() };
}

/** What the kitchen cooks for a day's deliveries, item by item, earliest first. */
export function getProductionUseCase(
  query: ProductionQuery,
  deps: { dashboardRepo: DashboardRepo; timeZone: string },
): Promise<ProductionLine[]> {
  return deps.dashboardRepo.production(query, deps.timeZone);
}
