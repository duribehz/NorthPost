import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import { moneyCentsSchema } from "@/infrastructure/http/contracts.js";
import type { OrderDetail } from "../entities/order.js";
import type { OrderRepo, UpdateOrderError } from "../interfaces/order-repo.js";
import { blankToNull, CustomerRequest, OrderLineRequest } from "./create-order.js";

export const UpdateOrderRequest = z
  .object({
    customer: CustomerRequest.partial().optional(),
    notes: z.string().trim().max(2000).nullish(),
    branchId: z.uuid().optional(),
    takenBy: z.uuid().optional(),
    deliveryDate: z.iso.datetime({ offset: true }).optional(),
    discount: moneyCentsSchema.optional(),
    items: z
      .array(OrderLineRequest)
      .min(1)
      .optional()
      .describe(
        "Replaces all of the order's lines. Items it already had keep their price; new ones take the item's current price.",
      ),
  })
  .openapi("UpdateOrder");

export type UpdateOrderRequest = z.infer<typeof UpdateOrderRequest>;

/** Edits an order that wasn't delivered; fields left out stay as they are. */
export function updateOrderUseCase(
  orderId: string,
  data: UpdateOrderRequest,
  deps: { orderRepo: OrderRepo },
): Promise<Result<OrderDetail, UpdateOrderError>> {
  const { customer } = data;
  return deps.orderRepo.update(orderId, {
    ...data,
    // Fields left out stay as they are; sent empty, they are cleared.
    customer: customer && {
      name: customer.name,
      phone: customer.phone === undefined ? undefined : blankToNull(customer.phone),
      email: customer.email === undefined ? undefined : blankToNull(customer.email),
      address: customer.address === undefined ? undefined : blankToNull(customer.address),
    },
    notes: data.notes === undefined ? undefined : blankToNull(data.notes),
    deliveryDate: data.deliveryDate ? new Date(data.deliveryDate) : undefined,
  });
}
