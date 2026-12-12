import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { getMailer } from "@/infrastructure/email/mailer.js";
import { orderLink, orderQrImage } from "../emails/order-qr.js";
import { receiptImages } from "../emails/receipt-images.js";
import { DrizzleOrderRepo } from "../repositories/order-repo.js";
import { AddPaymentRequest, addPaymentUseCase } from "../usecases/add-payment.js";
import {
  ChangeOrderStatusRequest,
  changeOrderStatusUseCase,
} from "../usecases/change-order-status.js";
import { CreateOrderRequest, createOrderUseCase } from "../usecases/create-order.js";
import { deleteOrderUseCase } from "../usecases/delete-order.js";
import { deletePaymentUseCase } from "../usecases/delete-payment.js";
import { getOrderUseCase } from "../usecases/get-order.js";
import { ListOrdersQuery, listOrdersUseCase } from "../usecases/list-orders.js";
import {
  OrderDetailResponse,
  OrderPageMeta,
  OrderListEntryResponse,
  OrderSummaryResponse,
  toOrderDetailResponse,
  toOrderListEntryResponse,
  toOrderSummaryResponse,
} from "../usecases/order-response.js";
import {
  ReceiptEmailOutcome,
  sendNewOrderReceipt,
  SendReceiptRequest,
  sendReceiptUseCase,
  SentReceiptResponse,
} from "../usecases/send-receipt.js";
import { UpdateOrderRequest, updateOrderUseCase } from "../usecases/update-order.js";

const OrderIdParams = z.object({
  orderId: z.uuid().openapi({ param: { name: "orderId", in: "path" } }),
});

const PaymentIdParams = OrderIdParams.extend({
  paymentId: z.uuid().openapi({ param: { name: "paymentId", in: "path" } }),
});

const OrderData = { "application/json": { schema: z.object({ data: OrderDetailResponse }) } };
const ErrorBody = { "application/json": { schema: errorSchema } };

function jsonBody<T extends z.ZodType>(schema: T) {
  return { required: true, content: { "application/json": { schema } } };
}

export const ordersRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

ordersRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getOrders",
    tags: ["Orders"],
    summary: "List a page of orders, earliest delivery first",
    request: { query: ListOrdersQuery },
    responses: {
      200: {
        description: "Orders",
        content: {
          "application/json": {
            schema: z.object({ data: z.array(OrderListEntryResponse), meta: OrderPageMeta }),
          },
        },
      },
      400: { description: "Invalid filters", content: ErrorBody },
    },
  }),
  async (ctx) => {
    const query = ctx.req.valid("query");
    const { orders, total, statusCounts } = await listOrdersUseCase(
      query,
      orderDeps(ctx.get("db")),
    );
    return ctx.json(
      {
        data: orders.map(toOrderListEntryResponse),
        meta: { page: query.page, pageSize: query.pageSize, total, statusCounts },
      },
      200,
    );
  },
);

ordersRouter.openapi(
  createRoute({
    method: "get",
    path: "/{orderId}",
    operationId: "getOrdersOrderId",
    tags: ["Orders"],
    summary: "Get an order with its items and payments",
    request: { params: OrderIdParams },
    responses: {
      200: { description: "Order", content: OrderData },
      400: { description: "Invalid order ID", content: ErrorBody },
      404: { description: "Order not found", content: ErrorBody },
    },
  }),
  async (ctx) => {
    const { orderId } = ctx.req.valid("param");
    const result = await getOrderUseCase(orderId, orderDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toOrderDetailResponse(result.unwrap()) }, 200);
  },
);

ordersRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postOrders",
    tags: ["Orders"],
    summary: "Take an order as the signed-in user",
    description:
      "Prices each line at the item's current price. Subtotal, total and payment status are calculated.",
    request: { body: jsonBody(CreateOrderRequest) },
    responses: {
      201: {
        description:
          "Order created. When the customer left an email, the receipt is sent to it; meta says how that went.",
        content: {
          "application/json": {
            schema: z.object({
              data: OrderDetailResponse,
              meta: z.object({ receiptEmail: ReceiptEmailOutcome }),
            }),
          },
        },
      },
      400: {
        description:
          "Invalid order: unknown branch, user or item, repeated item, discount over the subtotal or overpayment",
        content: ErrorBody,
      },
    },
  }),
  async (ctx) => {
    const result = await createOrderUseCase(
      ctx.req.valid("json"),
      ctx.get("userId"),
      orderDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    const order = result.unwrap();
    const receiptEmail = await sendNewOrderReceipt(order, receiptEmailDeps());
    return ctx.json({ data: toOrderDetailResponse(order), meta: { receiptEmail } }, 201);
  },
);

ordersRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{orderId}",
    operationId: "patchOrdersOrderId",
    tags: ["Orders"],
    summary: "Edit an order that wasn't delivered",
    request: { params: OrderIdParams, body: jsonBody(UpdateOrderRequest) },
    responses: {
      200: { description: "Order updated", content: OrderData },
      400: { description: "Invalid changes", content: ErrorBody },
      404: { description: "Order not found", content: ErrorBody },
      409: {
        description: "The order was delivered, or the new total is less than what was paid",
        content: ErrorBody,
      },
    },
  }),
  async (ctx) => {
    const { orderId } = ctx.req.valid("param");
    const result = await updateOrderUseCase(
      orderId,
      ctx.req.valid("json"),
      orderDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toOrderDetailResponse(result.unwrap()) }, 200);
  },
);

ordersRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{orderId}/status",
    operationId: "patchOrdersOrderIdStatus",
    tags: ["Orders"],
    summary: "Move an order to another status",
    request: { params: OrderIdParams, body: jsonBody(ChangeOrderStatusRequest) },
    responses: {
      200: { description: "Status changed", content: OrderData },
      400: {
        description: "Invalid status change, or unknown delivering user",
        content: ErrorBody,
      },
      404: { description: "Order not found", content: ErrorBody },
      409: { description: "The order was already delivered", content: ErrorBody },
    },
  }),
  async (ctx) => {
    const { orderId } = ctx.req.valid("param");
    const result = await changeOrderStatusUseCase(
      orderId,
      ctx.req.valid("json"),
      orderDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toOrderDetailResponse(result.unwrap()) }, 200);
  },
);

ordersRouter.openapi(
  createRoute({
    method: "post",
    path: "/{orderId}/payments",
    operationId: "postOrdersOrderIdPayments",
    tags: ["Orders"],
    summary: "Record a payment on an order",
    request: { params: OrderIdParams, body: jsonBody(AddPaymentRequest) },
    responses: {
      201: { description: "Payment recorded", content: OrderData },
      400: { description: "Invalid payment, or more than the balance", content: ErrorBody },
      404: { description: "Order not found", content: ErrorBody },
    },
  }),
  async (ctx) => {
    const { orderId } = ctx.req.valid("param");
    const result = await addPaymentUseCase(
      orderId,
      ctx.req.valid("json"),
      orderDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toOrderDetailResponse(result.unwrap()) }, 201);
  },
);

ordersRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{orderId}/payments/{paymentId}",
    operationId: "deleteOrdersOrderIdPaymentsPaymentId",
    tags: ["Orders"],
    summary: "Remove a payment from an order",
    request: { params: PaymentIdParams },
    responses: {
      200: { description: "Payment removed", content: OrderData },
      400: { description: "Invalid ID", content: ErrorBody },
      404: { description: "Order or payment not found", content: ErrorBody },
    },
  }),
  async (ctx) => {
    const { orderId, paymentId } = ctx.req.valid("param");
    const result = await deletePaymentUseCase(orderId, paymentId, orderDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toOrderDetailResponse(result.unwrap()) }, 200);
  },
);

ordersRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{orderId}",
    operationId: "deleteOrdersOrderId",
    tags: ["Orders"],
    summary: "Delete an order that wasn't delivered, with its items and payments",
    request: { params: OrderIdParams },
    responses: {
      200: { description: "Order deleted", content: OrderData },
      400: { description: "Invalid order ID", content: ErrorBody },
      404: { description: "Order not found", content: ErrorBody },
      409: { description: "The order was delivered", content: ErrorBody },
    },
  }),
  async (ctx) => {
    const { orderId } = ctx.req.valid("param");
    const result = await deleteOrderUseCase(orderId, orderDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toOrderDetailResponse(result.unwrap()) }, 200);
  },
);

ordersRouter.openapi(
  createRoute({
    method: "post",
    path: "/{orderId}/receipt/email",
    operationId: "postOrdersOrderIdReceiptEmail",
    tags: ["Orders"],
    summary: "Email the order's receipt",
    request: { params: OrderIdParams, body: jsonBody(SendReceiptRequest) },
    responses: {
      200: {
        description: "Receipt sent",
        content: { "application/json": { schema: z.object({ data: SentReceiptResponse }) } },
      },
      400: { description: "No address to send it to", content: ErrorBody },
      404: { description: "Order not found", content: ErrorBody },
      503: { description: "Email isn't configured or the provider failed", content: ErrorBody },
    },
  }),
  async (ctx) => {
    const { orderId } = ctx.req.valid("param");
    const result = await sendReceiptUseCase(orderId, ctx.req.valid("json"), {
      ...orderDeps(ctx.get("db")),
      ...receiptEmailDeps(),
    });
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

function receiptEmailDeps() {
  return {
    mailer: getMailer(),
    images: receiptImages,
    timeZone: process.env.APP_TIME_ZONE?.trim() || "America/Mexico_City",
    orderQr: (orderId: string) => orderQrImage(orderLink(orderId)),
  };
}

function orderDeps(db: Executor) {
  return { orderRepo: new DrizzleOrderRepo(db) };
}
