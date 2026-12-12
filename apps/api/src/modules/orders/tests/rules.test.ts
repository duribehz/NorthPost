import { describe, expect, test } from "bun:test";

import {
  changeStatus,
  checkLines,
  checkNotDelivered,
  checkPayment,
  checkTotalCoversPaid,
  orderTotals,
  paymentStatusFor,
  lineTotal,
  priceLines,
} from "../entities/order.js";

const cake = "30000000-0000-4000-8000-000000000001";
const flan = "30000000-0000-4000-8000-000000000002";
const user = "10000000-0000-4000-8000-000000000001";

describe("order rules", () => {
  test("an order has lines, each item once", () => {
    expect(checkLines([{ itemId: cake, quantity: 1 }]).isOk()).toBe(true);
    expect(checkLines([]).unwrapErr().code).toBe("ORDER_WITHOUT_ITEMS");
    expect(
      checkLines([
        { itemId: cake, quantity: 1 },
        { itemId: cake, quantity: 2 },
      ]).unwrapErr().code,
    ).toBe("DUPLICATE_ORDER_ITEM");
  });

  test("prices each line and adds up the subtotal", () => {
    const prices: Record<string, number> = { [cake]: 45000, [flan]: 12000 };
    const priced = priceLines(
      [
        { itemId: cake, quantity: 2000 },
        { itemId: flan, quantity: 3000 },
      ],
      (id) => prices[id]!,
    ).unwrap();

    expect(priced.subtotal).toBe(126000);
    expect(priced.lines.map((line) => line.total)).toEqual([90000, 36000]);
  });

  test("prices fractions of a kilo, rounded to the cent", () => {
    expect(lineTotal(2500, 113500)).toBe(283750);
    expect(lineTotal(500, 113500)).toBe(56750);
    expect(lineTotal(333, 100)).toBe(33);
    expect(lineTotal(335, 100)).toBe(34);
  });

  test("refuses amounts too big to store", () => {
    const result = priceLines(
      [{ itemId: cake, quantity: 2_000_000 }],
      () => Number.MAX_SAFE_INTEGER,
    );
    expect(result.unwrapErr().code).toBe("INVALID_ORDER_AMOUNT");
  });

  test("total is subtotal minus discount, and the discount can't pass the subtotal", () => {
    expect(orderTotals(10000, 2500).unwrap()).toEqual({
      subtotal: 10000,
      discount: 2500,
      total: 7500,
    });
    expect(orderTotals(10000, 10000).unwrap().total).toBe(0);
    expect(orderTotals(10000, 10001).unwrapErr().code).toBe("DISCOUNT_EXCEEDS_SUBTOTAL");
  });

  test("an order is paid once payments reach the total", () => {
    expect(paymentStatusFor(10000, 0)).toBe("no_advance");
    expect(paymentStatusFor(10000, 1)).toBe("pending_balance");
    expect(paymentStatusFor(10000, 9999)).toBe("pending_balance");
    expect(paymentStatusFor(10000, 10000)).toBe("paid");
    expect(paymentStatusFor(0, 0)).toBe("paid");
  });

  test("payments never pass the total", () => {
    expect(checkPayment(10000, 4000, 6000).isOk()).toBe(true);
    expect(checkPayment(10000, 4000, 6001).unwrapErr().code).toBe("OVERPAYMENT");
  });

  test("an edited order still covers what was paid", () => {
    expect(checkTotalCoversPaid(5000, 5000).isOk()).toBe(true);
    expect(checkTotalCoversPaid(4999, 5000).unwrapErr().code).toBe("TOTAL_BELOW_PAID");
  });

  test("a delivered order is not changed", () => {
    expect(checkNotDelivered({ status: "in_preparation" }).isOk()).toBe(true);
    expect(checkNotDelivered({ status: "delivered" }).unwrapErr().code).toBe("ORDER_DELIVERED");
    expect(changeStatus({ status: "delivered" }, "captured", null).unwrapErr().code).toBe(
      "ORDER_DELIVERED",
    );
  });

  test("delivering needs who delivered, and only delivering takes one", () => {
    expect(changeStatus({ status: "captured" }, "delivered", user).unwrap()).toEqual({
      status: "delivered",
      deliveredBy: user,
    });
    expect(changeStatus({ status: "captured" }, "delivered", undefined).unwrapErr().code).toBe(
      "DELIVERED_BY_REQUIRED",
    );
    expect(changeStatus({ status: "captured" }, "in_preparation", user).unwrapErr().code).toBe(
      "DELIVERED_BY_NOT_ALLOWED",
    );
    expect(changeStatus({ status: "in_preparation" }, "captured", undefined).unwrap()).toEqual({
      status: "captured",
      deliveredBy: null,
    });
  });
});
