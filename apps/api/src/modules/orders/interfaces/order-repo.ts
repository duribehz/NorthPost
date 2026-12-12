import type { Result } from "oxide.ts";

import type {
  DeliveredByNotAllowedError,
  DeliveredByRequiredError,
  DiscountExceedsSubtotalError,
  DuplicateOrderItemError,
  EmptyOrderError,
  InvalidOrderAmountError,
  OrderBranchNotFoundError,
  OrderDeliveredError,
  OrderDetail,
  OrderListEntry,
  OrderItemNotFoundError,
  OrderNotFoundError,
  OrderPaymentStatus,
  OrderStatus,
  OrderSummary,
  OrderUserNotFoundError,
  OverpaymentError,
  PaymentMethod,
  PaymentNotFoundError,
  RequestedLine,
  TotalBelowPaidError,
  Customer,
} from "../entities/order.js";

export type OrderPageRequest = { page: number; pageSize: number };

export type OrderPage = {
  orders: OrderListEntry[];
  /** Orders that match every filter. */
  total: number;
  /** Orders that match every filter but the status, by status. */
  statusCounts: Record<OrderStatus, number>;
};

export type OrderFilters = {
  /** Part of the customer's name or phone. */
  search?: string;
  branchId?: string;
  status?: OrderStatus;
  paymentStatus?: OrderPaymentStatus;
  /** Orders to deliver from this moment on. */
  deliveryFrom?: Date;
  /** Orders to deliver up to this moment. */
  deliveryTo?: Date;
};

export type NewPayment = { method: PaymentMethod; amount: number };

export type NewOrder = {
  customer: Customer;
  notes: string | null;
  branchId: string;
  takenBy: string;
  deliveryDate: Date;
  discount: number;
  items: RequestedLine[];
  payments: NewPayment[];
};

/** Changes to an order; `items`, when given, replaces all of its lines. */
export type OrderChanges = Partial<Omit<NewOrder, "payments" | "customer">> & {
  customer?: Partial<Customer>;
};

type LinesError =
  | EmptyOrderError
  | DuplicateOrderItemError
  | OrderItemNotFoundError
  | InvalidOrderAmountError
  | DiscountExceedsSubtotalError;

export type CreateOrderError =
  | LinesError
  | OrderBranchNotFoundError
  | OrderUserNotFoundError
  | OverpaymentError;

export type UpdateOrderError =
  | LinesError
  | OrderNotFoundError
  | OrderDeliveredError
  | OrderBranchNotFoundError
  | OrderUserNotFoundError
  | TotalBelowPaidError;

export type ChangeOrderStatusError =
  | OrderNotFoundError
  | OrderDeliveredError
  | DeliveredByRequiredError
  | DeliveredByNotAllowedError
  | OrderUserNotFoundError;

export type AddPaymentError = OrderNotFoundError | OverpaymentError;

export type DeletePaymentError = OrderNotFoundError | PaymentNotFoundError;

export type DeleteOrderError = OrderNotFoundError | OrderDeliveredError;

/**
 * Orders with their lines and payments. Each change runs in one transaction that locks the
 * order, checks the rules there, and undoes everything when it answers with an error.
 */
export interface OrderRepo {
  /** Orders matching `filters`, newest first. */
  /** A page of the orders that match, newest first, with how many match in each status. */
  findPage(filters: OrderFilters, page: OrderPageRequest): Promise<OrderPage>;
  findById(id: string): Promise<OrderDetail | undefined>;
  /** Stores an order priced at its items' current prices, with any payments made up front. */
  create(order: NewOrder): Promise<Result<OrderDetail, CreateOrderError>>;
  /**
   * Edits an order that wasn't delivered. Lines for items it already had keep their price;
   * new ones take the item's current price.
   */
  update(id: string, changes: OrderChanges): Promise<Result<OrderDetail, UpdateOrderError>>;
  changeStatus(
    id: string,
    status: OrderStatus,
    deliveredBy: string | null | undefined,
  ): Promise<Result<OrderDetail, ChangeOrderStatusError>>;
  addPayment(id: string, payment: NewPayment): Promise<Result<OrderDetail, AddPaymentError>>;
  deletePayment(id: string, paymentId: string): Promise<Result<OrderDetail, DeletePaymentError>>;
  /** Deletes an order that wasn't delivered, with its lines and payments. */
  delete(id: string): Promise<Result<OrderDetail, DeleteOrderError>>;
}
