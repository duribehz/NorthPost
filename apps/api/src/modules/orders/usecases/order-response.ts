import { z } from "@hono/zod-openapi";

import { moneyCentsSchema } from "@/infrastructure/http/contracts.js";
import {
  ORDER_PAYMENT_STATUSES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  type OrderDetail,
  type OrderSummary,
} from "../entities/order.js";

const Person = z
  .object({ id: z.uuid(), firstName: z.string(), lastName: z.string(), userName: z.string() })
  .openapi("OrderPerson");
const Branch = z.object({ id: z.uuid(), name: z.string() }).openapi("OrderBranch");

const orderSummaryShape = {
  id: z.uuid(),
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

const OrderLineResponse = z
  .object({
    id: z.uuid(),
    item: z.object({ id: z.uuid(), name: z.string() }),
    quantity: z.number().int().positive(),
    unitPrice: moneyCentsSchema.describe("The item's price when it was added to the order."),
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
