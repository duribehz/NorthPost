import { z } from "@hono/zod-openapi";

import { ORDER_PAYMENT_STATUSES, ORDER_STATUSES, type OrderSummary } from "../entities/order.js";
import type { OrderRepo } from "../interfaces/order-repo.js";

export const ListOrdersQuery = z.object({
  branchId: z
    .uuid()
    .optional()
    .openapi({ param: { name: "branchId", in: "query" } }),
  status: z
    .enum(ORDER_STATUSES)
    .optional()
    .openapi({ param: { name: "status", in: "query" } }),
  paymentStatus: z
    .enum(ORDER_PAYMENT_STATUSES)
    .optional()
    .openapi({ param: { name: "paymentStatus", in: "query" } }),
  deliveryFrom: z.iso
    .datetime({ offset: true })
    .optional()
    .openapi({
      param: { name: "deliveryFrom", in: "query" },
      description: "Only orders to deliver from this moment on.",
    }),
  deliveryTo: z.iso
    .datetime({ offset: true })
    .optional()
    .openapi({
      param: { name: "deliveryTo", in: "query" },
      description: "Only orders to deliver up to this moment.",
    }),
});

export type ListOrdersQuery = z.infer<typeof ListOrdersQuery>;

export function listOrdersUseCase(
  query: ListOrdersQuery,
  deps: { orderRepo: OrderRepo },
): Promise<OrderSummary[]> {
  return deps.orderRepo.findAll({
    branchId: query.branchId,
    status: query.status,
    paymentStatus: query.paymentStatus,
    deliveryFrom: query.deliveryFrom ? new Date(query.deliveryFrom) : undefined,
    deliveryTo: query.deliveryTo ? new Date(query.deliveryTo) : undefined,
  });
}
