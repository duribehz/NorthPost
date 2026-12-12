const currencyFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

/** Formatea centavos como pesos: 185000 → "$1,850.00". */
export function formatMoney(cents: number) {
  return currencyFormatter.format(cents / 100);
}

/** Centavos → texto editable sin símbolo: 185000 → "1850.00". */
export function centsToInput(cents: number) {
  return (cents / 100).toFixed(2);
}

/**
 * Texto capturado → centavos. Acepta "$1,850", "1850.5", "1850.50".
 * Regresa null si está vacío o no es un monto válido.
 */
export function parseMoneyToCents(value: string) {
  const normalized = value.replace(/[$,\s]/g, "");
  if (!/^\d{1,9}(\.\d{0,2})?$/.test(normalized)) return null;
  const [pesos, decimals = ""] = normalized.split(".");
  return Number(pesos) * 100 + Number(decimals.padEnd(2, "0"));
}
