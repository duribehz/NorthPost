import type { Result } from "oxide.ts";

import type { OrderDetail } from "../entities/order.js";
import type { DeleteOrderError, OrderRepo } from "../interfaces/order-repo.js";

export function deleteOrderUseCase(
  orderId: string,
  deps: { orderRepo: OrderRepo },
): Promise<Result<OrderDetail, DeleteOrderError>> {
  return deps.orderRepo.delete(orderId);
}
