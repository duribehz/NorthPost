import { Err, Ok, type Result } from "oxide.ts";

import { OrderNotFoundError, type OrderDetail } from "../entities/order.js";
import type { OrderRepo } from "../interfaces/order-repo.js";

export async function getOrderUseCase(
  orderId: string,
  deps: { orderRepo: OrderRepo },
): Promise<Result<OrderDetail, OrderNotFoundError>> {
  const order = await deps.orderRepo.findById(orderId);
  return order ? Ok(order) : Err(new OrderNotFoundError());
}
