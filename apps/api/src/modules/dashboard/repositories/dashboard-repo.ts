import { and, asc, count, desc, eq, sql, type SQL } from "drizzle-orm";

import type { Executor } from "@/infrastructure/database/client.js";
import { items } from "@/infrastructure/database/schema/items.js";
import { orderItems } from "@/infrastructure/database/schema/order-items.js";
import { orders } from "@/infrastructure/database/schema/orders.js";
import { payments } from "@/infrastructure/database/schema/payments.js";
import { ORDER_STATUSES, type OrderStatus } from "@/modules/orders/entities/order.js";
import type { DashboardFilters, DashboardSummary, ProductionLine } from "../entities/dashboard.js";
import type { DashboardRepo } from "../interfaces/dashboard-repo.js";

const TOP_ITEMS = 5;

/** The calendar day an order is delivered on, where the business is. */
function deliveryDay(timeZone: string) {
  return sql`(${orders.deliveryDate} at time zone ${timeZone})::date`;
}

function conditions(
  { from, to, branchId }: { from: string; to: string; branchId?: string },
  timeZone: string,
): SQL[] {
  const day = deliveryDay(timeZone);
  return [
    sql`${day} >= ${from}::date`,
    sql`${day} <= ${to}::date`,
    ...(branchId ? [eq(orders.branchId, branchId)] : []),
  ];
}

const asNumber = (value: SQL) => value.mapWith(Number);

export class DrizzleDashboardRepo implements DashboardRepo {
  constructor(private readonly conn: Executor) {}

  async summary(filters: DashboardFilters, timeZone: string): Promise<DashboardSummary> {
    const where = and(...conditions(filters, timeZone));
    const paidByOrder = this.conn
      .select({
        orderId: payments.orderId,
        amount: sql`sum(${payments.amount})`.as("amount"),
        count: count().as("count"),
      })
      .from(payments)
      .groupBy(payments.orderId)
      .as("paid_by_order");
    const paid = sql`coalesce(${paidByOrder.amount}, 0)`;

    const [[totals], byStatus, byDay, topItems] = await Promise.all([
      this.conn
        .select({
          orders: count(),
          delivered: asNumber(sql`count(*) filter (where ${orders.status} = 'delivered')`),
          sales: asNumber(sql`coalesce(sum(${orders.total}), 0)`),
          paymentsCount: asNumber(sql`coalesce(sum(${paidByOrder.count}), 0)`),
          paidAmount: asNumber(sql`coalesce(sum(${paidByOrder.amount}), 0)`),
          ordersWithBalance: asNumber(sql`count(*) filter (where ${orders.total} > ${paid})`),
          balanceAmount: asNumber(sql`coalesce(sum(greatest(${orders.total} - ${paid}, 0)), 0)`),
        })
        .from(orders)
        .leftJoin(paidByOrder, eq(paidByOrder.orderId, orders.id))
        .where(where),
      this.conn
        .select({ status: orders.status, count: count() })
        .from(orders)
        .where(where)
        .groupBy(orders.status),
      this.conn
        // As text: node-postgres would turn a date into a Date at the server's midnight.
        .select({
          day: sql<string>`to_char(${deliveryDay(timeZone)}, 'YYYY-MM-DD')`,
          orders: count(),
        })
        .from(orders)
        .where(where)
        .groupBy(sql`1`)
        .orderBy(sql`1`),
      this.conn
        .select({
          itemId: items.id,
          name: items.name,
          quantity: asNumber(sql`sum(${orderItems.quantity})`),
        })
        .from(orderItems)
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .innerJoin(items, eq(items.id, orderItems.itemId))
        .where(where)
        .groupBy(items.id, items.name)
        .orderBy(desc(sql`sum(${orderItems.quantity})`), asc(items.name))
        .limit(TOP_ITEMS),
    ]);

    const statusCounts = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0])) as Record<
      OrderStatus,
      number
    >;
    for (const row of byStatus) statusCounts[row.status] = row.count;

    return {
      totals: totals ?? {
        orders: 0,
        delivered: 0,
        sales: 0,
        paymentsCount: 0,
        paidAmount: 0,
        ordersWithBalance: 0,
        balanceAmount: 0,
      },
      byDay,
      statusCounts,
      topItems,
    };
  }

  production(
    { day, branchId }: { day: string; branchId?: string },
    timeZone: string,
  ): Promise<ProductionLine[]> {
    const firstDelivery = sql<Date>`min(${orders.deliveryDate})`.mapWith(orders.deliveryDate);
    return this.conn
      .select({
        itemId: items.id,
        name: items.name,
        quantity: asNumber(sql`sum(${orderItems.quantity})`),
        orders: asNumber(sql`count(distinct ${orders.id})`),
        firstDelivery,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .innerJoin(items, eq(items.id, orderItems.itemId))
      .where(and(...conditions({ from: day, to: day, branchId }, timeZone)))
      .groupBy(items.id, items.name)
      .orderBy(sql`min(${orders.deliveryDate})`, asc(items.name));
  }
}
