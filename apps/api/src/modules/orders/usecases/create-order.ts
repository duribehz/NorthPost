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

export const CreateOrderRequest = z
  .object({
    branchId: z.uuid(),
    takenBy: z.uuid().describe("User who took the order."),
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

export function createOrderUseCase(
  data: CreateOrderRequest,
  deps: { orderRepo: OrderRepo },
): Promise<Result<OrderDetail, CreateOrderError>> {
  return deps.orderRepo.create({ ...data, deliveryDate: new Date(data.deliveryDate) });
}
