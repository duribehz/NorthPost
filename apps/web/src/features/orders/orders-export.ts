import { getOrders } from "@/api/generated/orders/orders";
import type { GetOrdersParams, OrderListEntry } from "@/api/generated/models";
import { downloadCsv } from "@/lib/csv";
import { formatMoney } from "@/lib/money";
import { printTable } from "@/lib/print-table";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "./labels";
import { formatQuantity } from "./order-math";

const PAGE_SIZE = 100;
/** Tope para no colgar el navegador: más que una temporada completa. */
const MAX_ORDERS = 5000;

const dayFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const timeFormatter = new Intl.DateTimeFormat("es-MX", { timeStyle: "short", hour12: false });

/** "BACALAO · 2.5 kg" */
export function itemLabel(item: OrderListEntry["items"][number]) {
  return `${item.name} · ${formatQuantity(item.quantity)} kg`;
}

/** Todos los pedidos que cumplen los filtros, página por página. */
export async function fetchAllOrders(
  filters: Omit<GetOrdersParams, "page" | "pageSize">,
): Promise<OrderListEntry[]> {
  const all: OrderListEntry[] = [];
  for (let page = 1; all.length < MAX_ORDERS; page += 1) {
    const response = await getOrders({ ...filters, page, pageSize: PAGE_SIZE });
    if (response.status !== 200) throw new Error("No se pudieron cargar los pedidos");
    all.push(...response.data.data);
    if (page * PAGE_SIZE >= response.data.meta.total) break;
  }
  return all;
}

export function exportOrdersCsv(orders: OrderListEntry[], fileName: string) {
  const money = (cents: number) => (cents / 100).toFixed(2);
  downloadCsv(fileName, [
    [
      "Cliente",
      "Teléfono",
      "Correo",
      "Sucursal",
      "Fecha de entrega",
      "Pasa a recoger",
      "Artículos",
      "Total",
      "Pagado",
      "Saldo",
      "Pago",
      "Estado",
      "Notas",
    ],
    ...orders.map((order) => {
      const delivery = new Date(order.deliveryDate);
      return [
        order.customer.name,
        order.customer.phone ?? "",
        order.customer.email ?? "",
        order.branch.name,
        dayFormatter.format(delivery),
        timeFormatter.format(delivery),
        order.items.map(itemLabel).join("; "),
        money(order.total),
        money(order.paid),
        money(order.balance),
        PAYMENT_STATUS_LABELS[order.paymentStatus],
        ORDER_STATUS_LABELS[order.status],
        order.notes ?? "",
      ];
    }),
  ]);
}

export function printOrders(orders: OrderListEntry[], subtitle: string) {
  printTable({
    title: "Pedidos",
    subtitle,
    columns: [
      { header: "Cliente" },
      { header: "Sucursal" },
      { header: "Entrega" },
      { header: "Artículos" },
      { header: "Total", align: "right" },
      { header: "Saldo", align: "right" },
      { header: "Estado" },
    ],
    rows: orders.map((order) => {
      const delivery = new Date(order.deliveryDate);
      return [
        order.customer.phone ? [order.customer.name, order.customer.phone] : order.customer.name,
        order.branch.name,
        [dayFormatter.format(delivery), `Recoge ${timeFormatter.format(delivery)}`],
        order.items.map(itemLabel),
        formatMoney(order.total),
        formatMoney(order.balance),
        [ORDER_STATUS_LABELS[order.status], PAYMENT_STATUS_LABELS[order.paymentStatus]],
      ];
    }),
  });
}
