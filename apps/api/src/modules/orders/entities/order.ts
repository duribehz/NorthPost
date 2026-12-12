import { Err, Ok, type Result } from "oxide.ts";

export const ORDER_STATUSES = ["captured", "in_preparation", "delivered"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Nothing paid yet, part of it paid, or all of it. */
export const ORDER_PAYMENT_STATUSES = ["no_advance", "pending_balance", "paid"] as const;
export type OrderPaymentStatus = (typeof ORDER_PAYMENT_STATUSES)[number];

export const PAYMENT_METHODS = ["credit_card", "debit_card", "transfer", "cash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type Person = { id: string; firstName: string; lastName: string; userName: string };
export type BranchRef = { id: string; name: string };
/** Who the order is for. */
export type Customer = {
  name: string;
  phone: string | null;
  email: string | null;
};

/** An order as listed: everything but its lines and payments. Money is in integer cents. */
export type OrderSummary = {
  id: string;
  customer: Customer;
  notes: string | null;
  branch: BranchRef;
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  subtotal: number;
  discount: number;
  total: number;
  /** What has been paid so far. */
  paid: number;
  /** What is left to pay: total - paid. */
  balance: number;
  takenBy: Person;
  deliveredBy: Person | null;
  deliveryDate: Date;
  createdAt: Date;
};

/** One dish of an order, as the list shows it. */
export type OrderItemBrief = { itemId: string; name: string; quantity: number };

/** An order in the list: its summary plus what it has. */
export type OrderListEntry = OrderSummary & { items: OrderItemBrief[] };

export type OrderLine = {
  id: string;
  item: { id: string; name: string };
  quantity: number;
  /** The item's price when it was added to the order. */
  unitPrice: number;
  total: number;
};

export type OrderPayment = {
  id: string;
  method: PaymentMethod;
  amount: number;
  paidAt: Date;
};

export type OrderDetail = OrderSummary & { items: OrderLine[]; payments: OrderPayment[] };

// Rules:
// - an order has at least one line, and an item appears in only one of its lines;
// - quantities are in thousandths of a kilo (1000 = 1 kg); a line costs quantity × the item's
//   price per kilo when the item was added, rounded to the cent; the order's subtotal is
//   the sum of its lines, and total = subtotal - discount, so the discount can't pass the subtotal;
// - payments never add up to more than the total; the order is paid when they reach it;
// - a delivered order is not edited, moved to another status or deleted; payments can still be
//   added to or removed from it, to settle a pending balance;
// - an order is delivered by someone, and only a delivered order has who delivered it.

export class OrderNotFoundError extends Error {
  readonly code = "ORDER_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Order not found");
  }
}

export class OrderBranchNotFoundError extends Error {
  readonly code = "BRANCH_NOT_FOUND";
  readonly kind = "invalid";
  constructor() {
    super("Branch not found");
  }
}

export class OrderUserNotFoundError extends Error {
  readonly code = "USER_NOT_FOUND";
  readonly kind = "invalid";
  constructor() {
    super("User not found");
  }
}

export class OrderItemNotFoundError extends Error {
  readonly code = "ITEM_NOT_FOUND";
  readonly kind = "invalid";
  constructor() {
    super("One or more items do not exist");
  }
}

export class PaymentNotFoundError extends Error {
  readonly code = "PAYMENT_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Payment not found");
  }
}

export class EmptyOrderError extends Error {
  readonly code = "ORDER_WITHOUT_ITEMS";
  readonly kind = "invalid";
  constructor() {
    super("An order needs at least one item");
  }
}

export class DuplicateOrderItemError extends Error {
  readonly code = "DUPLICATE_ORDER_ITEM";
  readonly kind = "invalid";
  constructor() {
    super("An item can appear only once in an order; change its quantity instead");
  }
}

export class InvalidOrderAmountError extends Error {
  readonly code = "INVALID_ORDER_AMOUNT";
  readonly kind = "invalid";
  constructor() {
    super("The order amounts are out of range");
  }
}

export class DiscountExceedsSubtotalError extends Error {
  readonly code = "DISCOUNT_EXCEEDS_SUBTOTAL";
  readonly kind = "invalid";
  constructor() {
    super("The discount can't be greater than the subtotal");
  }
}

export class OverpaymentError extends Error {
  readonly code = "OVERPAYMENT";
  readonly kind = "invalid";
  constructor(balance: number) {
    super(`Payments can't exceed the order total; the pending balance is ${balance} cents`);
  }
}

export class TotalBelowPaidError extends Error {
  readonly code = "TOTAL_BELOW_PAID";
  readonly kind = "conflict";
  constructor(paid: number) {
    super(`The new total can't be less than what was already paid (${paid} cents)`);
  }
}

export class OrderDeliveredError extends Error {
  readonly code = "ORDER_DELIVERED";
  readonly kind = "conflict";
  constructor() {
    super("The order was already delivered");
  }
}

export class DeliveredByRequiredError extends Error {
  readonly code = "DELIVERED_BY_REQUIRED";
  readonly kind = "invalid";
  constructor() {
    super("Say who delivered the order");
  }
}

export class DeliveredByNotAllowedError extends Error {
  readonly code = "DELIVERED_BY_NOT_ALLOWED";
  readonly kind = "invalid";
  constructor() {
    super("Only a delivered order has who delivered it");
  }
}

/** A line as requested: an item and how many. */
export type RequestedLine = { itemId: string; quantity: number };

/** A line ready to store, at the price it is sold at. */
export type PricedLine = RequestedLine & { unitPrice: number; total: number };

export function checkLines(
  lines: RequestedLine[],
): Result<RequestedLine[], EmptyOrderError | DuplicateOrderItemError> {
  if (lines.length === 0) return Err(new EmptyOrderError());
  const itemIds = new Set(lines.map((line) => line.itemId));
  if (itemIds.size !== lines.length) return Err(new DuplicateOrderItemError());
  return Ok(lines);
}

/** What a line costs: `quantity` thousandths of a kilo at `unitPrice` cents per kilo, to the cent. */
export function lineTotal(quantity: number, unitPrice: number) {
  return Math.round((quantity * unitPrice) / 1000);
}

/** Prices each line with `priceOf(itemId)` and adds them up. */
export function priceLines(
  lines: RequestedLine[],
  priceOf: (itemId: string) => number,
): Result<{ lines: PricedLine[]; subtotal: number }, InvalidOrderAmountError> {
  const priced = lines.map((line) => {
    const unitPrice = priceOf(line.itemId);
    return { ...line, unitPrice, total: lineTotal(line.quantity, unitPrice) };
  });
  const subtotal = priced.reduce((sum, line) => sum + line.total, 0);
  const inRange = (value: number) => Number.isSafeInteger(value) && value >= 0;
  if (!inRange(subtotal) || !priced.every((line) => inRange(line.total))) {
    return Err(new InvalidOrderAmountError());
  }
  return Ok({ lines: priced, subtotal });
}

export function orderTotals(
  subtotal: number,
  discount: number,
): Result<{ subtotal: number; discount: number; total: number }, DiscountExceedsSubtotalError> {
  if (discount > subtotal) return Err(new DiscountExceedsSubtotalError());
  return Ok({ subtotal, discount, total: subtotal - discount });
}

export function paymentStatusFor(total: number, paid: number): OrderPaymentStatus {
  if (paid >= total) return "paid";
  return paid > 0 ? "pending_balance" : "no_advance";
}

/** Whether `amount` more can be paid on an order of `total` that has `paid` already. */
export function checkPayment(
  total: number,
  paid: number,
  amount: number,
): Result<void, OverpaymentError> {
  return paid + amount > total ? Err(new OverpaymentError(total - paid)) : Ok(undefined);
}

/** Whether an edited order still covers what was paid on it. */
export function checkTotalCoversPaid(
  total: number,
  paid: number,
): Result<void, TotalBelowPaidError> {
  return total < paid ? Err(new TotalBelowPaidError(paid)) : Ok(undefined);
}

export function checkNotDelivered(order: {
  status: OrderStatus;
}): Result<void, OrderDeliveredError> {
  return order.status === "delivered" ? Err(new OrderDeliveredError()) : Ok(undefined);
}

/** The status and deliverer an order moves to. */
export function changeStatus(
  order: { status: OrderStatus },
  status: OrderStatus,
  deliveredBy: string | null | undefined,
): Result<
  { status: OrderStatus; deliveredBy: string | null },
  OrderDeliveredError | DeliveredByRequiredError | DeliveredByNotAllowedError
> {
  const notDelivered = checkNotDelivered(order);
  if (notDelivered.isErr()) return notDelivered;
  if (status === "delivered") {
    return deliveredBy ? Ok({ status, deliveredBy }) : Err(new DeliveredByRequiredError());
  }
  return deliveredBy ? Err(new DeliveredByNotAllowedError()) : Ok({ status, deliveredBy: null });
}
