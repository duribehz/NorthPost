import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import { moneyCentsSchema } from "@/infrastructure/http/contracts.js";
import { PAYMENT_METHODS, type OrderDetail } from "../entities/order.js";
import type { CreateOrderError, OrderRepo } from "../interfaces/order-repo.js";

export const OrderLineRequest = z
  .object({
    itemId: z.uuid(),
    quantity: z.number().int().positive().max(100_000),
  })
  .openapi("OrderLineRequest");

export const PaymentRequest = z
  .object({
    method: z.enum(PAYMENT_METHODS),
    amount: moneyCentsSchema.positive(),
  })
  .openapi("PaymentRequest");

export const CustomerRequest = z
  .object({
    name: z.string().trim().min(1).max(200),
    phone: z.string().trim().max(50).nullish(),
    email: z.email().max(200).nullish(),
    address: z.string().trim().max(500).nullish(),
  })
  .openapi("CustomerRequest");

export const CreateOrderRequest = z
  .object({
    customer: CustomerRequest,
    notes: z.string().trim().max(2000).nullish(),
    branchId: z.uuid(),
    deliveryDate: z.iso.datetime({ offset: true }),
    discount: moneyCentsSchema.default(0),
    items: z.array(OrderLineRequest).min(1),
    payments: z
      .array(PaymentRequest)
      .default([])
      .describe(
        "Payments made when the order was taken; they can't add up to more than the total.",
      ),
  })
  .openapi("CreateOrder");

export type CreateOrderRequest = z.infer<typeof CreateOrderRequest>;

/** Takes an order as `takenBy`, the signed-in user. */
export function createOrderUseCase(
  data: CreateOrderRequest,
  takenBy: string,
  deps: { orderRepo: OrderRepo },
): Promise<Result<OrderDetail, CreateOrderError>> {
  return deps.orderRepo.create({
    ...data,
    customer: {
      name: data.customer.name,
      phone: blankToNull(data.customer.phone),
      email: blankToNull(data.customer.email),
      address: blankToNull(data.customer.address),
    },
    notes: blankToNull(data.notes),
    takenBy,
    deliveryDate: new Date(data.deliveryDate),
  });
}

/** Optional text left empty is stored as nothing, not as an empty string. */
export function blankToNull(value: string | null | undefined) {
  return value ? value : null;
}
