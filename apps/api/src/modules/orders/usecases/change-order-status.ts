import { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import { ORDER_STATUSES, type OrderDetail } from "../entities/order.js";
import type { ChangeOrderStatusError, OrderRepo } from "../interfaces/order-repo.js";

export const ChangeOrderStatusRequest = z
  .object({
    status: z.enum(ORDER_STATUSES),
    deliveredBy: z
      .uuid()
      .optional()
      .describe("User who delivered the order; required for, and only for, delivered."),
  })
  .openapi("ChangeOrderStatus");

export type ChangeOrderStatusRequest = z.infer<typeof ChangeOrderStatusRequest>;

export function changeOrderStatusUseCase(
  orderId: string,
  data: ChangeOrderStatusRequest,
  deps: { orderRepo: OrderRepo },
): Promise<Result<OrderDetail, ChangeOrderStatusError>> {
  return deps.orderRepo.changeStatus(orderId, data.status, data.deliveredBy);
}
