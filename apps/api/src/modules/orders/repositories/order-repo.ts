import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Err, Ok, type Result } from "oxide.ts";

import type { Executor } from "@/infrastructure/database/client.js";
import { branches } from "@/infrastructure/database/schema/branches.js";
import { items } from "@/infrastructure/database/schema/items.js";
import { orderItems } from "@/infrastructure/database/schema/order-items.js";
import { orders } from "@/infrastructure/database/schema/orders.js";
import { payments } from "@/infrastructure/database/schema/payments.js";
import { users } from "@/infrastructure/database/schema/users.js";
import { inTransactionResult } from "@/infrastructure/database/transaction.js";
import {
  changeStatus,
  checkLines,
  checkNotDelivered,
  checkPayment,
  checkTotalCoversPaid,
  OrderBranchNotFoundError,
  OrderItemNotFoundError,
  OrderNotFoundError,
  OrderUserNotFoundError,
  orderTotals,
  PaymentNotFoundError,
  paymentStatusFor,
  priceLines,
  type DuplicateOrderItemError,
  type EmptyOrderError,
  type InvalidOrderAmountError,
  type OrderDetail,
  ORDER_STATUSES,
  type OrderStatus,
  type OrderSummary,
  type PricedLine,
  type RequestedLine,
} from "../entities/order.js";
import type {
  AddPaymentError,
  ChangeOrderStatusError,
  CreateOrderError,
  DeleteOrderError,
  DeletePaymentError,
  NewOrder,
  NewPayment,
  OrderChanges,
  OrderFilters,
  OrderPage,
  OrderPageRequest,
  OrderRepo,
  UpdateOrderError,
} from "../interfaces/order-repo.js";

const takenByUser = alias(users, "taken_by_user");
const deliveredByUser = alias(users, "delivered_by_user");

const paidSoFar =
  sql<number>`coalesce((select sum(${payments.amount}) from ${payments} where ${payments.orderId} = ${orders.id}), 0)`.mapWith(
    Number,
  );

const summaryColumns = {
  id: orders.id,
  customer: {
    name: orders.customerName,
    phone: orders.customerPhone,
    email: orders.customerEmail,
  },
  notes: orders.notes,
  status: orders.status,
  paymentStatus: orders.paymentStatus,
  subtotal: orders.subtotal,
  discount: orders.discount,
  total: orders.total,
  paid: paidSoFar,
  deliveryDate: orders.deliveryDate,
  createdAt: orders.createdAt,
  branch: { id: branches.id, name: branches.name },
  takenBy: {
    id: takenByUser.id,
    firstName: takenByUser.firstName,
    lastName: takenByUser.lastName,
    userName: takenByUser.userName,
  },
  deliveredBy: {
    id: deliveredByUser.id,
    firstName: deliveredByUser.firstName,
    lastName: deliveredByUser.lastName,
    userName: deliveredByUser.userName,
  },
};

export class DrizzleOrderRepo implements OrderRepo {
  constructor(private readonly conn: Executor) {}

  async findPage(filters: OrderFilters, { page, pageSize }: OrderPageRequest): Promise<OrderPage> {
    const shared = sharedConditions(filters);
    const matching = and(...shared, ...(filters.status ? [eq(orders.status, filters.status)] : []));

    const [rows, [{ total } = { total: 0 }], byStatus] = await Promise.all([
      selectSummaries(this.conn)
        .where(matching)
        // Earliest pickup first; same time, in the order they were taken.
        .orderBy(asc(orders.deliveryDate), asc(orders.createdAt), asc(orders.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.conn.select({ total: count() }).from(orders).where(matching),
      this.conn
        .select({ status: orders.status, count: count() })
        .from(orders)
        .where(and(...shared))
        .groupBy(orders.status),
    ]);

    const statusCounts = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0])) as Record<
      OrderStatus,
      number
    >;
    for (const row of byStatus) statusCounts[row.status] = row.count;

    // The page's dishes in one query, heaviest first within each order.
    const lines = rows.length
      ? await this.conn
          .select({
            orderId: orderItems.orderId,
            itemId: items.id,
            name: items.name,
            quantity: orderItems.quantity,
          })
          .from(orderItems)
          .innerJoin(items, eq(items.id, orderItems.itemId))
          .where(
            inArray(
              orderItems.orderId,
              rows.map((row) => row.id),
            ),
          )
          .orderBy(desc(orderItems.quantity), asc(items.name))
      : [];
    const linesByOrder = Map.groupBy(lines, (line) => line.orderId);

    return {
      orders: rows.map((row) => ({
        ...toSummary(row),
        items: (linesByOrder.get(row.id) ?? []).map(({ orderId: _orderId, ...line }) => line),
      })),
      total,
      statusCounts,
    };
  }

  findById(id: string) {
    return findOrder(this.conn, id);
  }

  create(order: NewOrder): Promise<Result<OrderDetail, CreateOrderError>> {
    return inTransactionResult<OrderDetail, CreateOrderError>(this.conn, async (tx) => {
      if (!(await branchExists(tx, order.branchId))) return Err(new OrderBranchNotFoundError());
      if (!(await userExists(tx, order.takenBy))) return Err(new OrderUserNotFoundError());

      const priced = await priceRequestedLines(tx, order.items, new Map());
      if (priced.isErr()) return priced;
      const { lines, subtotal } = priced.unwrap();

      const totals = orderTotals(subtotal, order.discount);
      if (totals.isErr()) return totals;
      const { total } = totals.unwrap();

      const paid = order.payments.reduce((sum, payment) => sum + payment.amount, 0);
      const payable = checkPayment(total, 0, paid);
      if (payable.isErr()) return payable;

      const [created] = await tx
        .insert(orders)
        .values({
          customerName: order.customer.name,
          customerPhone: order.customer.phone,
          customerEmail: order.customer.email,
          notes: order.notes,
          branchId: order.branchId,
          takenBy: order.takenBy,
          deliveryDate: order.deliveryDate,
          ...totals.unwrap(),
          paymentStatus: paymentStatusFor(total, paid),
        })
        .returning({ id: orders.id });
      await insertLines(tx, created!.id, lines);
      if (order.payments.length > 0) {
        await tx
          .insert(payments)
          .values(order.payments.map((payment) => ({ ...payment, orderId: created!.id })));
      }
      return Ok((await findOrder(tx, created!.id))!);
    });
  }

  update(id: string, changes: OrderChanges): Promise<Result<OrderDetail, UpdateOrderError>> {
    return inTransactionResult<OrderDetail, UpdateOrderError>(this.conn, async (tx) => {
      const order = await lockOrder(tx, id);
      if (!order) return Err(new OrderNotFoundError());
      const editable = checkNotDelivered(order);
      if (editable.isErr()) return editable;

      if (changes.branchId && !(await branchExists(tx, changes.branchId))) {
        return Err(new OrderBranchNotFoundError());
      }
      if (changes.takenBy && !(await userExists(tx, changes.takenBy))) {
        return Err(new OrderUserNotFoundError());
      }

      const current = await tx
        .select({
          itemId: orderItems.itemId,
          quantity: orderItems.quantity,
          unitPrice: orderItems.unitPrice,
          total: orderItems.total,
        })
        .from(orderItems)
        .where(eq(orderItems.orderId, id));
      const currentPrices = new Map(current.map((line) => [line.itemId, line.unitPrice]));

      let lines: PricedLine[] = current;
      let subtotal = order.subtotal;
      if (changes.items) {
        const priced = await priceRequestedLines(tx, changes.items, currentPrices);
        if (priced.isErr()) return priced;
        ({ lines, subtotal } = priced.unwrap());
      }

      const totals = orderTotals(subtotal, changes.discount ?? order.discount);
      if (totals.isErr()) return totals;
      const { total } = totals.unwrap();
      const paid = await paidOn(tx, id);
      const covered = checkTotalCoversPaid(total, paid);
      if (covered.isErr()) return covered;

      await tx
        .update(orders)
        .set({
          customerName: changes.customer?.name,
          customerPhone: changes.customer?.phone,
          customerEmail: changes.customer?.email,
          notes: changes.notes,
          branchId: changes.branchId,
          takenBy: changes.takenBy,
          deliveryDate: changes.deliveryDate,
          ...totals.unwrap(),
          paymentStatus: paymentStatusFor(total, paid),
        })
        .where(eq(orders.id, id));
      if (changes.items) {
        await tx.delete(orderItems).where(eq(orderItems.orderId, id));
        await insertLines(tx, id, lines);
      }
      return Ok((await findOrder(tx, id))!);
    });
  }

  changeStatus(
    id: string,
    status: OrderStatus,
    deliveredBy: string | null | undefined,
  ): Promise<Result<OrderDetail, ChangeOrderStatusError>> {
    return inTransactionResult<OrderDetail, ChangeOrderStatusError>(this.conn, async (tx) => {
      const order = await lockOrder(tx, id);
      if (!order) return Err(new OrderNotFoundError());

      const next = changeStatus(order, status, deliveredBy);
      if (next.isErr()) return next;
      const change = next.unwrap();
      if (change.deliveredBy && !(await userExists(tx, change.deliveredBy))) {
        return Err(new OrderUserNotFoundError());
      }

      await tx.update(orders).set(change).where(eq(orders.id, id));
      return Ok((await findOrder(tx, id))!);
    });
  }

  addPayment(id: string, payment: NewPayment): Promise<Result<OrderDetail, AddPaymentError>> {
    return inTransactionResult<OrderDetail, AddPaymentError>(this.conn, async (tx) => {
      const order = await lockOrder(tx, id);
      if (!order) return Err(new OrderNotFoundError());

      const paid = await paidOn(tx, id);
      const payable = checkPayment(order.total, paid, payment.amount);
      if (payable.isErr()) return payable;

      await tx.insert(payments).values({ ...payment, orderId: id });
      await tx
        .update(orders)
        .set({ paymentStatus: paymentStatusFor(order.total, paid + payment.amount) })
        .where(eq(orders.id, id));
      return Ok((await findOrder(tx, id))!);
    });
  }

  deletePayment(id: string, paymentId: string): Promise<Result<OrderDetail, DeletePaymentError>> {
    return inTransactionResult<OrderDetail, DeletePaymentError>(this.conn, async (tx) => {
      const order = await lockOrder(tx, id);
      if (!order) return Err(new OrderNotFoundError());

      const [deleted] = await tx
        .delete(payments)
        .where(and(eq(payments.id, paymentId), eq(payments.orderId, id)))
        .returning({ id: payments.id });
      if (!deleted) return Err(new PaymentNotFoundError());

      await tx
        .update(orders)
        .set({ paymentStatus: paymentStatusFor(order.total, await paidOn(tx, id)) })
        .where(eq(orders.id, id));
      return Ok((await findOrder(tx, id))!);
    });
  }

  delete(id: string): Promise<Result<OrderDetail, DeleteOrderError>> {
    return inTransactionResult<OrderDetail, DeleteOrderError>(this.conn, async (tx) => {
      const order = await lockOrder(tx, id);
      if (!order) return Err(new OrderNotFoundError());
      const deletable = checkNotDelivered(order);
      if (deletable.isErr()) return deletable;

      const detail = (await findOrder(tx, id))!;
      await tx.delete(orders).where(eq(orders.id, id));
      return Ok(detail);
    });
  }
}

/** Every filter but the status, which the status counts leave out. */
function sharedConditions(filters: OrderFilters): SQL[] {
  const conditions: SQL[] = [];
  const search = filters.search?.trim();
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    const matches: SQL[] = [
      ilike(orders.customerName, pattern),
      ilike(orders.customerPhone, pattern),
    ];
    // "5512345678" also finds "55 1234 5678".
    const digits = search.replace(/\D/g, "");
    if (digits) {
      matches.push(
        sql`regexp_replace(coalesce(${orders.customerPhone}, ''), '[^0-9]', '', 'g') like ${`%${digits}%`}`,
      );
    }
    conditions.push(or(...matches)!);
  }
  if (filters.branchId) conditions.push(eq(orders.branchId, filters.branchId));
  if (filters.paymentStatus) conditions.push(eq(orders.paymentStatus, filters.paymentStatus));
  if (filters.deliveryFrom) conditions.push(gte(orders.deliveryDate, filters.deliveryFrom));
  if (filters.deliveryTo) conditions.push(lte(orders.deliveryDate, filters.deliveryTo));
  return conditions;
}

/** Searches for the text as typed: % and _ are not wildcards. */
function escapeLike(text: string) {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function selectSummaries(conn: Executor) {
  return conn
    .select(summaryColumns)
    .from(orders)
    .innerJoin(branches, eq(branches.id, orders.branchId))
    .innerJoin(takenByUser, eq(takenByUser.id, orders.takenBy))
    .leftJoin(deliveredByUser, eq(deliveredByUser.id, orders.deliveredBy));
}

type SummaryRow = Awaited<ReturnType<typeof selectSummaries>>[number];

function toSummary(row: SummaryRow): OrderSummary {
  return { ...row, balance: row.total - row.paid };
}

async function findOrder(conn: Executor, id: string): Promise<OrderDetail | undefined> {
  const [row] = await selectSummaries(conn).where(eq(orders.id, id));
  if (!row) return undefined;

  const lines = await conn
    .select({
      id: orderItems.id,
      item: { id: items.id, name: items.name },
      quantity: orderItems.quantity,
      unitPrice: orderItems.unitPrice,
      total: orderItems.total,
    })
    .from(orderItems)
    .innerJoin(items, eq(items.id, orderItems.itemId))
    .where(eq(orderItems.orderId, id))
    .orderBy(asc(items.name));
  const orderPayments = await conn
    .select({
      id: payments.id,
      method: payments.method,
      amount: payments.amount,
      paidAt: payments.paidAt,
    })
    .from(payments)
    .where(eq(payments.orderId, id))
    .orderBy(asc(payments.paidAt), asc(payments.id));

  return { ...toSummary(row), items: lines, payments: orderPayments };
}

/** Locks the order until the transaction ends, so concurrent changes wait for this one. */
async function lockOrder(conn: Executor, id: string) {
  const [order] = await conn
    .select({
      status: orders.status,
      subtotal: orders.subtotal,
      discount: orders.discount,
      total: orders.total,
    })
    .from(orders)
    .where(eq(orders.id, id))
    .for("update");
  return order;
}

async function paidOn(conn: Executor, orderId: string) {
  const [row] = await conn
    .select({ paid: sql<number>`coalesce(sum(${payments.amount}), 0)`.mapWith(Number) })
    .from(payments)
    .where(eq(payments.orderId, orderId));
  return row?.paid ?? 0;
}

/**
 * Checks and prices requested lines: items in `keptPrices` keep that price, the rest take the
 * item's current one.
 */
async function priceRequestedLines(
  conn: Executor,
  requested: RequestedLine[],
  keptPrices: Map<string, number>,
): Promise<
  Result<
    { lines: PricedLine[]; subtotal: number },
    EmptyOrderError | DuplicateOrderItemError | OrderItemNotFoundError | InvalidOrderAmountError
  >
> {
  const checked = checkLines(requested);
  if (checked.isErr()) return checked;

  const itemIds = requested.map((line) => line.itemId);
  const found = await conn
    .select({ id: items.id, price: items.price })
    .from(items)
    .where(inArray(items.id, itemIds));
  if (found.length !== itemIds.length) return Err(new OrderItemNotFoundError());
  const currentPrices = new Map(found.map((item) => [item.id, item.price]));

  return priceLines(requested, (itemId) => keptPrices.get(itemId) ?? currentPrices.get(itemId)!);
}

function insertLines(conn: Executor, orderId: string, lines: PricedLine[]) {
  return conn.insert(orderItems).values(
    lines.map((line) => ({
      orderId,
      itemId: line.itemId,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      total: line.total,
    })),
  );
}

async function branchExists(conn: Executor, id: string) {
  const [branch] = await conn.select({ id: branches.id }).from(branches).where(eq(branches.id, id));
  return Boolean(branch);
}

async function userExists(conn: Executor, id: string) {
  const [user] = await conn.select({ id: users.id }).from(users).where(eq(users.id, id));
  return Boolean(user);
}
