import { parseMoneyToCents } from "@/lib/money";

export type DiscountMode = "percent" | "amount";

/** Una línea del pedido mientras se captura. */
export type DraftLine = { itemId: string; name: string; unitPrice: number; quantity: number };

export const MAX_QUANTITY = 99_999;

export function subtotalOf(lines: DraftLine[]) {
  return lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
}

/**
 * El descuento en centavos. En porcentaje se calcula sobre el subtotal y se redondea al
 * centavo. Regresa null si lo capturado no es válido; vacío cuenta como sin descuento.
 */
export function discountCents(subtotal: number, mode: DiscountMode, input: string) {
  const value = input.trim();
  if (!value) return 0;
  if (mode === "amount") return parseMoneyToCents(value);
  const normalized = value.replace(/\s|%/g, "");
  if (!/^\d{1,3}(\.\d{0,2})?$/.test(normalized)) return null;
  const percent = Number(normalized);
  if (percent > 100) return null;
  return Math.round((subtotal * percent) / 100);
}

/** Cantidad capturada a mano: entero de 1 a MAX_QUANTITY, o null. */
export function parseQuantity(input: string) {
  if (!/^\d{1,5}$/.test(input.trim())) return null;
  const quantity = Number(input);
  return quantity >= 1 && quantity <= MAX_QUANTITY ? quantity : null;
}

/** Une la fecha del calendario con la hora "HH:mm" en un instante con zona horaria. */
export function deliveryInstant(date: Date, time: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const instant = new Date(date);
  instant.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return instant.toISOString();
}
