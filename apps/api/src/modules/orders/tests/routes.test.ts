import { describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import { errorHandler } from "@/infrastructure/http/error-handler.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import {
  OrderDeliveredError,
  OrderNotFoundError,
  OverpaymentError,
  PaymentNotFoundError,
  TotalBelowPaidError,
  type OrderDetail,
} from "../entities/order.js";
import type {
  AddPaymentError,
  ChangeOrderStatusError,
  CreateOrderError,
  DeleteOrderError,
  DeletePaymentError,
  NewOrder,
  NewPayment,
  OrderChanges,
  OrderFilters,
  OrderRepo,
  UpdateOrderError,
} from "../interfaces/order-repo.js";

const ids = {
  order: "40000000-0000-4000-8000-000000000001",
  branch: "20000000-0000-4000-8000-000000000001",
  user: "10000000-0000-4000-8000-000000000001",
  item: "30000000-0000-4000-8000-000000000001",
  payment: "50000000-0000-4000-8000-000000000001",
};

const person = { id: ids.user, firstName: "Ana", lastName: "López", userName: "ana" };

const order: OrderDetail = {
  id: ids.order,
  branch: { id: ids.branch, name: "Centro" },
  status: "captured",
  paymentStatus: "pending_balance",
  subtotal: 90000,
  discount: 0,
  total: 90000,
  paid: 50000,
  balance: 40000,
  takenBy: person,
  deliveredBy: null,
  deliveryDate: new Date("2026-12-20T18:00:00.000Z"),
  createdAt: new Date("2026-12-12T12:00:00.000Z"),
  items: [
    {
      id: "60000000-0000-4000-8000-000000000001",
      item: { id: ids.item, name: "Pastel" },
      quantity: 2,
      unitPrice: 45000,
      total: 90000,
    },
  ],
  payments: [
    {
      id: ids.payment,
      method: "cash",
      amount: 50000,
      paidAt: new Date("2026-12-12T12:00:00.000Z"),
    },
  ],
};

const orderJson = {
  ...order,
  deliveryDate: "2026-12-20T18:00:00.000Z",
  createdAt: "2026-12-12T12:00:00.000Z",
  payments: [{ ...order.payments[0], paidAt: "2026-12-12T12:00:00.000Z" }],
};

const { items: _items, payments: _payments, ...summaryJson } = orderJson;

// Only the Drizzle repo is replaced: these tests cover validation and how errors map to HTTP.
const orderRepo = {
  findAll: mock(async (_filters: OrderFilters) => [order]),
  findById: mock(async (id: string) => (id === ids.order ? order : undefined)),
  create: mock(async (_order: NewOrder): Promise<Result<OrderDetail, CreateOrderError>> =>
    Ok(order),
  ),
  update: mock(
    async (_id: string, _changes: OrderChanges): Promise<Result<OrderDetail, UpdateOrderError>> =>
      Ok(order),
  ),
  changeStatus: mock(
    async (
      _id: string,
      _status: string,
      _deliveredBy: string | null | undefined,
    ): Promise<Result<OrderDetail, ChangeOrderStatusError>> => Ok(order),
  ),
  addPayment: mock(
    async (_id: string, _payment: NewPayment): Promise<Result<OrderDetail, AddPaymentError>> =>
      Ok(order),
  ),
  deletePayment: mock(
    async (_id: string, _paymentId: string): Promise<Result<OrderDetail, DeletePaymentError>> =>
      Ok(order),
  ),
  delete: mock(async (_id: string): Promise<Result<OrderDetail, DeleteOrderError>> => Ok(order)),
} satisfies OrderRepo;

mock.module("../repositories/order-repo.js", () => ({
  DrizzleOrderRepo: function () {
    return orderRepo;
  },
}));

const { ordersRouter } = await import("../routers/orders.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();

  app.use("*", async (context, next) => {
    context.set("userId", ids.user);
    await next();
  });
  app.onError(errorHandler);
  app.route("/v1/orders", ordersRouter);
  configureOpenApi(app);

  return app;
}

function send(path: string, method: string, body: unknown) {
  return createTestApp().request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const newOrder = {
  branchId: ids.branch,
  deliveryDate: "2026-12-20T12:00:00-06:00",
  items: [{ itemId: ids.item, quantity: 2 }],
};

describe("order routes", () => {
  test("lists orders and passes the filters on", async () => {
    const response = await createTestApp().request(
      `/v1/orders?branchId=${ids.branch}&status=captured&paymentStatus=paid&deliveryFrom=2026-12-01T00:00:00Z`,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [summaryJson] });
    expect(orderRepo.findAll).toHaveBeenLastCalledWith({
      branchId: ids.branch,
      status: "captured",
      paymentStatus: "paid",
      deliveryFrom: new Date("2026-12-01T00:00:00Z"),
      deliveryTo: undefined,
    });
  });

  test("rejects an unknown status filter", async () => {
    const response = await createTestApp().request("/v1/orders?status=lost");

    expect(response.status).toBe(400);
  });

  test("gets an order with its items and payments", async () => {
    const response = await createTestApp().request(`/v1/orders/${ids.order}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: orderJson });
  });

  test("answers 404 for an order that does not exist", async () => {
    const response = await createTestApp().request(
      "/v1/orders/40000000-0000-4000-8000-000000000099",
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "ORDER_NOT_FOUND" } });
  });

  test("creates an order taken by the signed-in user, with no discount or payments by default", async () => {
    const response = await send("/v1/orders", "POST", newOrder);

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: orderJson });
    expect(orderRepo.create).toHaveBeenLastCalledWith({
      ...newOrder,
      takenBy: ids.user,
      deliveryDate: new Date("2026-12-20T18:00:00.000Z"),
      discount: 0,
      payments: [],
    });
  });

  test("rejects orders without items, with zero quantities, bad dates or unknown methods", async () => {
    for (const body of [
      { ...newOrder, items: [] },
      { ...newOrder, items: [{ itemId: ids.item, quantity: 0 }] },
      { ...newOrder, deliveryDate: "mañana" },
      { ...newOrder, payments: [{ method: "bitcoin", amount: 100 }] },
      { ...newOrder, payments: [{ method: "cash", amount: 0 }] },
      { ...newOrder, discount: -1 },
    ]) {
      const response = await send("/v1/orders", "POST", body);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    }
  });

  test("answers 400 for an overpayment on create", async () => {
    orderRepo.create.mockImplementationOnce(async () => Err(new OverpaymentError(90000)));
    const response = await send("/v1/orders", "POST", newOrder);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "OVERPAYMENT" } });
  });

  test("edits an order", async () => {
    const response = await send(`/v1/orders/${ids.order}`, "PATCH", { discount: 1000 });

    expect(response.status).toBe(200);
    expect(orderRepo.update).toHaveBeenLastCalledWith(ids.order, {
      discount: 1000,
      deliveryDate: undefined,
    });
  });

  test("answers 409 when the edit leaves the total below what was paid", async () => {
    orderRepo.update.mockImplementationOnce(async () => Err(new TotalBelowPaidError(50000)));
    const response = await send(`/v1/orders/${ids.order}`, "PATCH", { discount: 60000 });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "TOTAL_BELOW_PAID" } });
  });

  test("answers 409 when editing a delivered order", async () => {
    orderRepo.update.mockImplementationOnce(async () => Err(new OrderDeliveredError()));
    const response = await send(`/v1/orders/${ids.order}`, "PATCH", { discount: 0 });

    expect(response.status).toBe(409);
  });

  test("changes the status", async () => {
    const response = await send(`/v1/orders/${ids.order}/status`, "PATCH", {
      status: "delivered",
      deliveredBy: ids.user,
    });

    expect(response.status).toBe(200);
    expect(orderRepo.changeStatus).toHaveBeenLastCalledWith(ids.order, "delivered", ids.user);
  });

  test("records a payment", async () => {
    const response = await send(`/v1/orders/${ids.order}/payments`, "POST", {
      method: "transfer",
      amount: 40000,
    });

    expect(response.status).toBe(201);
    expect(orderRepo.addPayment).toHaveBeenLastCalledWith(ids.order, {
      method: "transfer",
      amount: 40000,
    });
  });

  test("removes a payment, answering 404 when it isn't on the order", async () => {
    const path = `/v1/orders/${ids.order}/payments/${ids.payment}`;
    expect((await createTestApp().request(path, { method: "DELETE" })).status).toBe(200);
    expect(orderRepo.deletePayment).toHaveBeenLastCalledWith(ids.order, ids.payment);

    orderRepo.deletePayment.mockImplementationOnce(async () => Err(new PaymentNotFoundError()));
    const missing = await createTestApp().request(path, { method: "DELETE" });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ error: { code: "PAYMENT_NOT_FOUND" } });
  });

  test("deletes an order, but not a delivered or missing one", async () => {
    const path = `/v1/orders/${ids.order}`;
    expect((await createTestApp().request(path, { method: "DELETE" })).status).toBe(200);

    orderRepo.delete.mockImplementationOnce(async () => Err(new OrderDeliveredError()));
    expect((await createTestApp().request(path, { method: "DELETE" })).status).toBe(409);

    orderRepo.delete.mockImplementationOnce(async () => Err(new OrderNotFoundError()));
    expect((await createTestApp().request(path, { method: "DELETE" })).status).toBe(404);
  });

  test("rejects an invalid order ID", async () => {
    orderRepo.update.mockClear();
    const response = await send("/v1/orders/not-a-uuid", "PATCH", { discount: 0 });

    expect(response.status).toBe(400);
    expect(orderRepo.update).not.toHaveBeenCalled();
  });

  test("publishes the order operations in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as {
      paths: Record<string, Record<string, unknown>>;
    };

    expect(document.paths["/v1/orders"]?.get).toBeDefined();
    expect(document.paths["/v1/orders"]?.post).toBeDefined();
    expect(document.paths["/v1/orders/{orderId}"]?.get).toBeDefined();
    expect(document.paths["/v1/orders/{orderId}"]?.patch).toBeDefined();
    expect(document.paths["/v1/orders/{orderId}"]?.delete).toBeDefined();
    expect(document.paths["/v1/orders/{orderId}/status"]?.patch).toBeDefined();
    expect(document.paths["/v1/orders/{orderId}/payments"]?.post).toBeDefined();
    expect(document.paths["/v1/orders/{orderId}/payments/{paymentId}"]?.delete).toBeDefined();
  });
});
