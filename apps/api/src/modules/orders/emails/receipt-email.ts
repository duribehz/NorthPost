import type { OrderDetail } from "../entities/order.js";

/** `cid:` names of the images that go inside the email (see receipt-images.ts). */
export const RECEIPT_IMAGES = {
  brandLogo: "currucucu-logo",
  appMark: "northpost-mark",
  orderQr: "order-qr",
} as const;

// The receipt's colors (web theme, light mode) written out: email clients don't read CSS variables.
const COLORS = {
  foreground: "#09090b",
  muted: "#71717b",
  border: "#e4e4e7",
  primary: "#e7000b",
  page: "#f4f4f5",
  card: "#ffffff",
};
const FONT = "'Geist', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const MONO = "'Geist Mono', 'SFMono-Regular', Menlo, Consolas, monospace";

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatters(timeZone: string) {
  const money = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
  const day = new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone,
  });
  const time = new Intl.DateTimeFormat("es-MX", { timeStyle: "short", hour12: false, timeZone });
  return {
    money: (cents: number) => money.format(cents / 100),
    day: (date: Date) => day.format(date),
    time: (date: Date) => time.format(date),
    kilos: (quantity: number) => String(quantity / 1000),
  };
}

/**
 * The receipt as an email: the same content and look as the web receipt (Figma "08 · Recibo"),
 * built with tables and inline styles, plus a plain-text version for clients without HTML.
 */
export function renderReceiptEmail(
  order: OrderDetail,
  options: {
    timeZone: string;
    /** Whether the order's QR image goes with the email: without it there is no QR block. */
    withQr?: boolean;
  },
) {
  const f = formatters(options.timeZone);
  const e = escapeHtml;
  const deliveryDay = f.day(order.deliveryDate);
  const takenBy = `${order.takenBy.firstName} ${order.takenBy.lastName}`;
  const delivery = `${deliveryDay} · Recoger en sucursal a las ${f.time(order.deliveryDate)}`;
  const payments = order.payments.map((payment, index) => ({
    label: `${index === 0 ? "Anticipo" : "Pago"} · ${f.day(payment.paidAt)}`,
    amount: f.money(payment.amount),
  }));

  const subject = `Tu recibo de Currucucú · entrega ${deliveryDay}`;

  const separator = `<tr><td style="padding:16px 0"><div style="height:1px;line-height:1px;font-size:1px;background:${COLORS.border}">&nbsp;</div></td></tr>`;
  const infoLine = (text: string) =>
    `<div style="font-size:12px;line-height:16px;color:${COLORS.muted};padding-top:4px">${text}</div>`;
  const row = (label: string, value: string, style: "default" | "muted" | "total" = "default") => {
    const size =
      style === "total"
        ? "font-size:16px;line-height:24px;font-weight:600"
        : "font-size:14px;line-height:20px";
    const labelColor = style === "total" ? COLORS.foreground : COLORS.muted;
    const valueColor = style === "muted" ? COLORS.muted : COLORS.foreground;
    return `<tr><td style="padding:8px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${size}"><tr><td style="color:${labelColor}">${label}</td><td align="right" style="color:${valueColor};white-space:nowrap">${value}</td></tr></table></td></tr>`;
  };

  const items = order.items
    .map(
      (line) =>
        `<tr><td style="padding:4px 12px 4px 0;font-size:14px;line-height:20px;color:${COLORS.foreground}">${e(line.item.name)} · <span style="white-space:nowrap">${f.kilos(line.quantity)} kg × ${f.money(line.unitPrice)}</span></td><td align="right" valign="top" style="padding:4px 0;font-size:14px;line-height:20px;color:${COLORS.foreground};white-space:nowrap">${f.money(line.total)}</td></tr>`,
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${e(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${COLORS.page};font-family:${FONT}">
<div style="display:none;max-height:0;overflow:hidden">Total ${f.money(order.total)} · saldo pendiente ${f.money(order.balance)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page}">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:400px;background:${COLORS.card};border:1px solid ${COLORS.border};border-radius:8px;font-family:${FONT};color:${COLORS.foreground}">
<tr><td style="padding:24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="padding-bottom:16px"><img src="cid:${RECEIPT_IMAGES.brandLogo}" width="106" height="64" alt="Currucucú" style="display:block;border:0;width:106px;height:64px;object-fit:contain"></td></tr>
<tr><td>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="40" valign="middle"><img src="cid:${RECEIPT_IMAGES.appMark}" width="32" height="32" alt="" style="display:block;border:0;width:32px;height:32px"></td>
<td valign="middle"><div style="font-size:16px;line-height:24px;font-weight:600">NorthPost</div><div style="font-size:12px;line-height:16px;color:${COLORS.muted}">Cenas navideñas</div></td>
<td align="right" valign="middle" style="font-family:${MONO};font-size:13px;line-height:20px;font-weight:500;color:${COLORS.primary};white-space:nowrap">${f.day(order.createdAt)}</td>
</tr></table>
</td></tr>
${separator}
<tr><td>
<div style="font-size:16px;line-height:24px;font-weight:600">Comprobante de pedido</div>
${infoLine(`Cliente: ${e(order.customer.name)}`)}
${infoLine(`Sucursal: ${e(order.branch.name)} · Atendió: ${e(takenBy)}`)}
${infoLine(`Entrega: ${delivery}`)}
</td></tr>
${separator}
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items}</table></td></tr>
${separator}
${row("Subtotal", f.money(order.subtotal))}
${order.discount > 0 ? row("Descuento", `−${f.money(order.discount)}`) : ""}
${row("Total", f.money(order.total), "total")}
${payments.map((payment) => row(payment.label, payment.amount, "muted")).join("")}
${row("Saldo pendiente", f.money(order.balance))}
${
  options.withQr
    ? `<tr><td align="center" style="padding-top:20px"><img src="cid:${RECEIPT_IMAGES.orderQr}" width="128" height="128" alt="Código QR del pedido" style="display:block;border:0;width:128px;height:128px"></td></tr>
<tr><td align="center" style="padding-top:6px;font-size:12px;line-height:16px;color:${COLORS.muted}">Muestra este código al recoger tu pedido</td></tr>`
    : ""
}
<tr><td align="center" style="padding-top:16px;font-size:12px;line-height:16px;color:${COLORS.muted}">¡Gracias por tu pedido!</td></tr>
</table>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    "Currucucú · NorthPost",
    "Comprobante de pedido",
    "",
    `Cliente: ${order.customer.name}`,
    `Sucursal: ${order.branch.name} · Atendió: ${takenBy}`,
    `Entrega: ${delivery}`,
    "",
    ...order.items.map(
      (line) =>
        `${line.item.name} · ${f.kilos(line.quantity)} kg × ${f.money(line.unitPrice)}: ${f.money(line.total)}`,
    ),
    "",
    `Subtotal: ${f.money(order.subtotal)}`,
    ...(order.discount > 0 ? [`Descuento: −${f.money(order.discount)}`] : []),
    `Total: ${f.money(order.total)}`,
    ...payments.map((payment) => `${payment.label}: ${payment.amount}`),
    `Saldo pendiente: ${f.money(order.balance)}`,
    "",
    "¡Gracias por tu pedido!",
  ].join("\n");

  return { subject, html, text };
}
