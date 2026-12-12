const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ORDER_PATH = new RegExp(`/orders/(${UUID})(?:[/?#]|$)`, "i");
const BARE_ID = new RegExp(`^${UUID}$`, "i");

/** Lo que abre el QR del recibo: el detalle del pedido en esta app. */
export function orderUrl(orderId: string, origin = window.location.origin) {
  return `${origin}/orders/${orderId}`;
}

/**
 * El pedido al que lleva un QR. Acepta el enlace del recibo (de cualquier dominio, para que
 * sirvan los recibos de pruebas o de otra dirección) o el id solo; cualquier otra cosa no es
 * un pedido.
 */
export function orderIdFromQr(text: string) {
  const value = text.trim();
  if (BARE_ID.test(value)) return value.toLowerCase();
  return value.match(ORDER_PATH)?.[1]?.toLowerCase();
}
