import { describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/infrastructure/http/error-handler.js";
import type { State } from "@/infrastructure/http/state.js";
import type { DashboardFilters, DashboardSummary, ProductionLine } from "../entities/dashboard.js";
import type { DashboardRepo } from "../interfaces/dashboard-repo.js";

const branchId = "20000000-0000-4000-8000-000000000001";
const itemId = "30000000-0000-4000-8000-000000000001";

const summary: DashboardSummary = {
  totals: {
    orders: 4,
    delivered: 1,
    sales: 800000,
    paymentsCount: 3,
    paidAmount: 300000,
    ordersWithBalance: 3,
    balanceAmount: 500000,
  },
  byDay: [{ day: "2026-12-24", orders: 4 }],
  statusCounts: { captured: 2, in_preparation: 1, delivered: 1 },
  topItems: [{ itemId, name: "Bacalao", quantity: 6500 }],
};

const line: ProductionLine = {
  itemId,
  name: "Bacalao",
  quantity: 6500,
  orders: 3,
  firstDelivery: new Date("2026-12-24T16:00:00.000Z"),
  sizes: [
    { quantity: 1500, orders: 1 },
    { quantity: 2500, orders: 2 },
  ],
};

const dashboardRepo = {
  summary: mock(async (_filters: DashboardFilters, _timeZone: string) => summary),
  production: mock(async (_filters: DashboardFilters, _timeZone: string) => [line]),
} satisfies DashboardRepo;

mock.module("../repositories/dashboard-repo.js", () => ({
  DrizzleDashboardRepo: function () {
    return dashboardRepo;
  },
}));

const { dashboardRouter } = await import("../routers/dashboard.js");

function get(path: string) {
  const app = new OpenAPIHono<State>();
  app.onError(errorHandler);
  app.route("/v1/dashboard", dashboardRouter);
  return app.request(path);
}

describe("GET /v1/dashboard/summary", () => {
  test("adds up the period by delivery day, with every day listed", async () => {
    const response = await get(
      `/v1/dashboard/summary?from=2026-12-22&to=2026-12-24&branchId=${branchId}`,
    );

    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.totals).toEqual(summary.totals);
    expect(data.byDay).toEqual([
      { day: "2026-12-22", orders: 0 },
      { day: "2026-12-23", orders: 0 },
      { day: "2026-12-24", orders: 4 },
    ]);
    expect(data.topItems).toEqual(summary.topItems);
    expect(dashboardRepo.summary).toHaveBeenLastCalledWith(
      { from: "2026-12-22", to: "2026-12-24", branchId },
      "America/Mexico_City",
    );
  });

  test("rejects periods that are backwards, too long or not dates", async () => {
    const backwards = await get("/v1/dashboard/summary?from=2026-12-24&to=2026-12-01");
    expect(backwards.status).toBe(400);
    expect((await backwards.json()).error.code).toBe("INVALID_PERIOD");

    expect((await get("/v1/dashboard/summary?from=2026-01-01&to=2026-12-31")).status).toBe(400);
    expect((await get("/v1/dashboard/summary?from=24/12/2026&to=2026-12-31")).status).toBe(400);
    expect((await get("/v1/dashboard/summary?to=2026-12-31")).status).toBe(400);
  });
});

test("GET /v1/dashboard/production lists what to cook in the period", async () => {
  const response = await get(
    `/v1/dashboard/production?from=2026-12-23&to=2026-12-24&branchId=${branchId}`,
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    data: [{ ...line, firstDelivery: "2026-12-24T16:00:00.000Z" }],
  });
  expect(dashboardRepo.production).toHaveBeenLastCalledWith(
    { from: "2026-12-23", to: "2026-12-24", branchId },
    "America/Mexico_City",
  );
  expect((await get("/v1/dashboard/production")).status).toBe(400);
  const backwards = await get("/v1/dashboard/production?from=2026-12-24&to=2026-12-01");
  expect((await backwards.json()).error.code).toBe("INVALID_PERIOD");
});
