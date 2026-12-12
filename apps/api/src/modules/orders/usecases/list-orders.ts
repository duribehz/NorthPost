import { z } from "@hono/zod-openapi";

import { ORDER_PAYMENT_STATUSES, ORDER_STATUSES } from "../entities/order.js";
import type { OrderPage, OrderRepo } from "../interfaces/order-repo.js";

export const ListOrdersQuery = z.object({
  search: z
    .string()
    .trim()
    .max(100)
    .optional()
    .openapi({
      param: { name: "search", in: "query" },
      description: "Part of the customer's name or phone; spaces in the phone don't matter.",
    }),
  page: z.coerce
    .number()
    .int()
    .min(1)
    .default(1)
    .openapi({ param: { name: "page", in: "query" } }),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(10)
    .openapi({ param: { name: "pageSize", in: "query" } }),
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
): Promise<OrderPage> {
  return deps.orderRepo.findPage(
    {
      search: query.search || undefined,
      branchId: query.branchId,
      status: query.status,
      paymentStatus: query.paymentStatus,
      deliveryFrom: query.deliveryFrom ? new Date(query.deliveryFrom) : undefined,
      deliveryTo: query.deliveryTo ? new Date(query.deliveryTo) : undefined,
    },
    { page: query.page, pageSize: query.pageSize },
  );
}
