import type { ProductionLineSizesItem } from "@/api/generated/models";
import { formatQuantity } from "@/features/orders/order-math";

/** "5 de 4 kg": cuántos pedidos llevan esa cantidad exacta. */
export function formatSize(size: ProductionLineSizesItem) {
  return `${size.orders} de ${formatQuantity(size.quantity)} kg`;
}

/** "2 de 2 kg, 5 de 4 kg": los pedidos de un platillo separados por cantidad. */
export function formatSizes(sizes: ProductionLineSizesItem[]) {
  return sizes.map(formatSize).join(", ");
}
