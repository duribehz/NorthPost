import type { z } from "@hono/zod-openapi";
import type { Result } from "oxide.ts";

import type { OrderDetail } from "../entities/order.js";
import type { AddPaymentError, OrderRepo } from "../interfaces/order-repo.js";
import { PaymentRequest } from "./create-order.js";

export const AddPaymentRequest = PaymentRequest.openapi("AddPayment");

export type AddPaymentRequest = z.infer<typeof AddPaymentRequest>;

export function addPaymentUseCase(
  orderId: string,
  data: AddPaymentRequest,
  deps: { orderRepo: OrderRepo },
): Promise<Result<OrderDetail, AddPaymentError>> {
  return deps.orderRepo.addPayment(orderId, data);
}
