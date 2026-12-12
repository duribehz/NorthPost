import QRCode from "qrcode";

import type { InlineImage } from "@/infrastructure/email/mailer.js";
import { RECEIPT_IMAGES } from "./receipt-email.js";

/** Where the app shows an order: what the receipt's QR opens. */
export function orderLink(orderId: string, webOrigin = process.env.WEB_ORIGIN) {
  const origin = (webOrigin?.trim() || "http://localhost:5173").replace(/\/+$/, "");
  return `${origin}/orders/${orderId}`;
}

/** The QR as a PNG to put inside the email, sharp enough to scan from a phone screen. */
export async function orderQrImage(link: string): Promise<InlineImage> {
  const content = await QRCode.toBuffer(link, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 1,
    width: 320,
    color: { dark: "#09090b", light: "#ffffff" },
  });
  return {
    contentId: RECEIPT_IMAGES.orderQr,
    filename: "pedido-qr.png",
    contentType: "image/png",
    content: new Uint8Array(content),
  };
}
