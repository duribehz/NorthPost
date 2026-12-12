import { parseMoneyToCents } from "@/lib/money";

export type DiscountMode = "percent" | "amount";

/**
 * Una línea del pedido mientras se captura. Como en el API, `quantity` son milésimas de kilo
 * (2500 = 2.5 kg) y `unitPrice` son centavos por kilo.
 */
export type DraftLine = { itemId: string; name: string; unitPrice: number; quantity: number };

export const ONE_KILO = 1000;
/** Lo que suben o bajan los botones + y −: medio kilo. */
export const QUANTITY_STEP = 500;
export const MAX_QUANTITY = 99_999 * ONE_KILO;

/** Lo que cuesta una línea, redondeado al centavo igual que en el API. */
export function lineTotal(quantity: number, unitPrice: number) {
  return Math.round((quantity * unitPrice) / ONE_KILO);
}

export function subtotalOf(lines: DraftLine[]) {
  return lines.reduce((sum, line) => sum + lineTotal(line.quantity, line.unitPrice), 0);
}

/** Milésimas de kilo como se escriben: 2500 → "2.5". */
export function formatQuantity(quantity: number) {
  return String(quantity / ONE_KILO);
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

/**
 * Kilos capturados a mano, con hasta 3 decimales ("2.5" o "2,5"), en milésimas de kilo.
 * Regresa null si no es una cantidad válida mayor a cero.
 */
export function parseQuantity(input: string) {
  const match = /^(\d{1,5})(?:[.,](\d{0,3}))?$/.exec(input.trim());
  if (!match) return null;
  const quantity = Number(match[1]) * ONE_KILO + Number((match[2] ?? "").padEnd(3, "0"));
  return quantity > 0 && quantity <= MAX_QUANTITY ? quantity : null;
}

/** Une la fecha del calendario con la hora "HH:mm" en un instante con zona horaria. */
export function deliveryInstant(date: Date, time: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const instant = new Date(date);
  instant.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return instant.toISOString();
}
