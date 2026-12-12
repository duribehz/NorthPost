import { inArray, sql } from "drizzle-orm";

import { lineTotal, paymentStatusFor } from "@/modules/orders/entities/order.js";
import { DB, pool } from "./client.js";
import { branches } from "./schema/branches.js";
import { items } from "./schema/items.js";
import { orderItems } from "./schema/order-items.js";
import { orders } from "./schema/orders.js";
import { payments } from "./schema/payments.js";
import { users } from "./schema/users.js";
import { parseOrdersCsv } from "./seeds/orders-csv.js";

// Replaces ALL the orders with the ones in the "Pedidos Navidad" spreadsheet (CSV export).
//   bun run db:seed-orders "<file.csv>"            shows what it would do, changes nothing
//   bun run db:seed-orders "<file.csv>" --confirm  deletes the orders and loads the CSV
// The CSV has customers' names and phones: keep it out of the repository.

const args = process.argv.slice(2);
const path = args.find((arg) => !arg.startsWith("--"));
const confirmed = args.includes("--confirm");

const money = (cents: number) =>
  `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

try {
  if (!path) throw new Error('Usage: bun run db:seed-orders "<file.csv>" [--confirm]');
  const file = Bun.file(path);
  if (!(await file.exists())) throw new Error(`No file at ${path}`);

  const menu = await DB.select({ id: items.id, name: items.name, price: items.price }).from(items);
  const { orders: rows, skipped } = parseOrdersCsv(await file.text(), menu);
  const itemByName = new Map(menu.map((item) => [item.name, item]));

  const [{ existing } = { existing: 0 }] = await DB.select({
    existing: sql<number>`count(*)::int`,
  }).from(orders);
  const branchNames = [...new Set(rows.map((row) => row.branchName))];
  const knownBranches = await DB.select().from(branches).where(inArray(branches.name, branchNames));
  const newBranches = branchNames.filter(
    (name) => !knownBranches.some((branch) => branch.name === name),
  );

  console.log(`CSV: ${rows.length} orders to load, ${skipped.length} left out.`);
  for (const row of skipped)
    console.log(`  · Left out row ${row.row} (${row.name}): ${row.reason}`);
  console.log(`Database: ${existing} orders now, all of them will be deleted.`);
  if (newBranches.length) console.log(`New branches: ${newBranches.join(", ")}`);

  if (!confirmed) {
    console.log("\nNothing changed. Run it again with --confirm to do it.");
  } else {
    // Orders are taken (and delivered) by the super admin: the spreadsheet doesn't say who.
    const [owner] = await DB.select({ id: users.id, role: users.role })
      .from(users)
      .where(inArray(users.role, ["super_admin", "admin"]))
      .orderBy(sql`${users.role} = 'super_admin' desc`)
      .limit(1);
    if (!owner) throw new Error("There is no admin to put as who took the orders");

    let total = 0;
    let paidTotal = 0;
    await DB.transaction(async (tx) => {
      if (newBranches.length) {
        await tx.insert(branches).values(newBranches.map((name) => ({ name })));
      }
      const branchByName = new Map(
        (await tx.select().from(branches).where(inArray(branches.name, branchNames))).map(
          (branch) => [branch.name, branch.id],
        ),
      );

      await tx.delete(orders);

      for (const row of rows) {
        const lines = row.items.map((line) => {
          const item = itemByName.get(line.name)!;
          return {
            itemId: item.id,
            quantity: line.quantity,
            unitPrice: item.price,
            total: lineTotal(line.quantity, item.price),
          };
        });
        const subtotal = lines.reduce((sum, line) => sum + line.total, 0);
        const paid = row.payments.reduce((sum, payment) => sum + payment.amount, 0);
        const [order] = await tx
          .insert(orders)
          .values({
            customerName: row.customerName,
            customerPhone: row.customerPhone,
            customerEmail: null,
            notes: row.notes,
            branchId: branchByName.get(row.branchName)!,
            status: row.delivered ? "delivered" : "captured",
            paymentStatus: paymentStatusFor(subtotal, paid),
            subtotal,
            discount: 0,
            total: subtotal,
            takenBy: owner.id,
            deliveredBy: row.delivered ? owner.id : null,
            deliveryDate: row.deliveryDate,
          })
          .returning({ id: orders.id });
        await tx.insert(orderItems).values(lines.map((line) => ({ ...line, orderId: order!.id })));
        if (row.payments.length) {
          await tx
            .insert(payments)
            .values(row.payments.map((payment) => ({ ...payment, orderId: order!.id })));
        }
        total += subtotal;
        paidTotal += paid;
      }
    });

    const [{ count } = { count: 0 }] = await DB.select({ count: sql<number>`count(*)::int` }).from(
      orders,
    );
    console.log(
      `\nDone: ${count} orders · sold ${money(total)} · paid ${money(paidTotal)} · pending ${money(total - paidTotal)}`,
    );
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
