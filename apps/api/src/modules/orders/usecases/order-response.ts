import { z } from "@hono/zod-openapi";

import { moneyCentsSchema, storedQuantitySchema } from "@/infrastructure/http/contracts.js";
import {
  ORDER_PAYMENT_STATUSES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  type OrderDetail,
  type OrderListEntry,
  type OrderSummary,
} from "../entities/order.js";

const Person = z
  .object({ id: z.uuid(), firstName: z.string(), lastName: z.string(), userName: z.string() })
  .openapi("OrderPerson");
const Branch = z.object({ id: z.uuid(), name: z.string() }).openapi("OrderBranch");
const Customer = z
  .object({
    name: z.string(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
  })
  .openapi("OrderCustomer");

const orderSummaryShape = {
  id: z.uuid(),
  customer: Customer,
  notes: z.string().nullable(),
  branch: Branch,
  status: z.enum(ORDER_STATUSES),
  paymentStatus: z.enum(ORDER_PAYMENT_STATUSES),
  subtotal: moneyCentsSchema,
  discount: moneyCentsSchema,
  total: moneyCentsSchema.describe("subtotal - discount, in integer cents."),
  paid: moneyCentsSchema.describe("What has been paid so far, in integer cents."),
  balance: moneyCentsSchema.describe("What is left to pay (total - paid), in integer cents."),
  takenBy: Person,
  deliveredBy: Person.nullable(),
  deliveryDate: z.iso.datetime(),
  createdAt: z.iso.datetime(),
};

export const OrderSummaryResponse = z.object(orderSummaryShape).openapi("OrderSummary");

// Extends the summary so the API description keeps `OrderSummary` as its base.
export const OrderListEntryResponse = OrderSummaryResponse.extend({
  items: z.array(
    z.object({
      itemId: z.uuid(),
      name: z.string(),
      quantity: storedQuantitySchema.describe("Kilos in thousandths: 2500 = 2.5 kg."),
    }),
  ),
}).openapi("OrderListEntry");

export const OrderPageMeta = z
  .object({
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int().describe("Orders that match every filter."),
    statusCounts: z
      .object({
        captured: z.number().int(),
        in_preparation: z.number().int(),
        delivered: z.number().int(),
      } satisfies Record<(typeof ORDER_STATUSES)[number], unknown>)
      .describe("Orders that match every filter but the status, by status."),
  })
  .openapi("OrderPageMeta");

const OrderLineResponse = z
  .object({
    id: z.uuid(),
    item: z.object({ id: z.uuid(), name: z.string() }),
    quantity: storedQuantitySchema.describe("Kilos in thousandths: 2500 = 2.5 kg."),
    unitPrice: moneyCentsSchema.describe(
      "The item's price per kilo when it was added to the order.",
    ),
    total: moneyCentsSchema,
  })
  .openapi("OrderLine");

const OrderPaymentResponse = z
  .object({
    id: z.uuid(),
    method: z.enum(PAYMENT_METHODS),
    amount: moneyCentsSchema,
    paidAt: z.iso.datetime(),
  })
  .openapi("OrderPayment");

export const OrderDetailResponse = z
  .object({
    ...orderSummaryShape,
    items: z.array(OrderLineResponse),
    payments: z.array(OrderPaymentResponse),
  })
  .openapi("OrderDetail");

export function toOrderSummaryResponse(order: OrderSummary) {
  return {
    id: order.id,
    customer: order.customer,
    notes: order.notes,
    branch: order.branch,
    status: order.status,
    paymentStatus: order.paymentStatus,
    subtotal: order.subtotal,
    discount: order.discount,
    total: order.total,
    paid: order.paid,
    balance: order.balance,
    takenBy: order.takenBy,
    deliveredBy: order.deliveredBy,
    deliveryDate: order.deliveryDate.toISOString(),
    createdAt: order.createdAt.toISOString(),
  };
}

export function toOrderListEntryResponse(order: OrderListEntry) {
  return { ...toOrderSummaryResponse(order), items: order.items };
}

export function toOrderDetailResponse(order: OrderDetail) {
  return {
    ...toOrderSummaryResponse(order),
    items: order.items,
    payments: order.payments.map((payment) => ({
      ...payment,
      paidAt: payment.paidAt.toISOString(),
    })),
  };
}
