import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { DrizzleDashboardRepo } from "../repositories/dashboard-repo.js";
import {
  getProductionUseCase,
  ProductionLineResponse,
  ProductionQuery,
  toProductionLineResponse,
} from "../usecases/get-production.js";
import {
  DashboardSummaryResponse,
  getSummaryUseCase,
  SummaryQuery,
} from "../usecases/get-summary.js";

const ErrorBody = { "application/json": { schema: errorSchema } };

export const dashboardRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

dashboardRouter.openapi(
  createRoute({
    method: "get",
    path: "/summary",
    operationId: "getDashboardSummary",
    tags: ["Dashboard"],
    summary: "Orders, sales, payments and best sellers for a delivery period",
    request: { query: SummaryQuery },
    responses: {
      200: {
        description: "The period's summary",
        content: { "application/json": { schema: z.object({ data: DashboardSummaryResponse }) } },
      },
      400: { description: "Invalid period", content: ErrorBody },
    },
  }),
  async (ctx) => {
    const result = await getSummaryUseCase(ctx.req.valid("query"), dashboardDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

dashboardRouter.openapi(
  createRoute({
    method: "get",
    path: "/production",
    operationId: "getDashboardProduction",
    tags: ["Dashboard"],
    summary: "What to cook for a period's deliveries",
    request: { query: ProductionQuery },
    responses: {
      200: {
        description: "Items to prepare, earliest delivery first",
        content: {
          "application/json": { schema: z.object({ data: z.array(ProductionLineResponse) }) },
        },
      },
      400: { description: "Invalid period or branch", content: ErrorBody },
    },
  }),
  async (ctx) => {
    const result = await getProductionUseCase(ctx.req.valid("query"), dashboardDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap().map(toProductionLineResponse) }, 200);
  },
);

function dashboardDeps(db: Executor) {
  return {
    dashboardRepo: new DrizzleDashboardRepo(db),
    timeZone: process.env.APP_TIME_ZONE?.trim() || "America/Mexico_City",
  };
}
