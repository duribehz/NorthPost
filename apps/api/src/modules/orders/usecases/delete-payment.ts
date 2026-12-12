import type { Result } from "oxide.ts";

import type { OrderDetail } from "../entities/order.js";
import type { DeletePaymentError, OrderRepo } from "../interfaces/order-repo.js";

export function deletePaymentUseCase(
  orderId: string,
  paymentId: string,
  deps: { orderRepo: OrderRepo },
): Promise<Result<OrderDetail, DeletePaymentError>> {
  return deps.orderRepo.deletePayment(orderId, paymentId);
}
