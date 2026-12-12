import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import type { InlineImage, Mailer, SendEmailError } from "@/infrastructure/email/mailer.js";
import { renderReceiptEmail } from "../emails/receipt-email.js";
import type { receiptImages } from "../emails/receipt-images.js";
import { OrderNotFoundError, type OrderDetail } from "../entities/order.js";
import type { OrderRepo } from "../interfaces/order-repo.js";

export const SendReceiptRequest = z
  .object({
    to: z
      .email()
      .max(200)
      .optional()
      .describe("Where to send it; the customer's email when left out."),
  })
  .openapi("SendReceipt");

export type SendReceiptRequest = z.infer<typeof SendReceiptRequest>;

export const SentReceiptResponse = z
  .object({ to: z.string().describe("The address the receipt went to.") })
  .openapi("SentReceipt");

export class ReceiptEmailMissingError extends Error {
  readonly code = "RECEIPT_EMAIL_MISSING";
  readonly kind = "invalid";
  constructor() {
    super("The order has no customer email; send one in `to`");
  }
}

export type SendReceiptError = OrderNotFoundError | ReceiptEmailMissingError | SendEmailError;

export type ReceiptEmailDeps = {
  mailer: Mailer;
  images: typeof receiptImages;
  timeZone: string;
  /** The QR that opens the order in the app; without it the receipt goes without QR. */
  orderQr?: (orderId: string) => Promise<InlineImage>;
};

/** Builds the receipt from the order as it is and emails it to `to`. */
export async function emailReceipt(
  order: OrderDetail,
  to: string,
  deps: ReceiptEmailDeps,
  idempotencyKey?: string,
): Promise<Result<{ to: string }, SendEmailError>> {
  // Without the logos or the QR the receipt still says everything it has to: send it anyway.
  const [logos, qr] = await Promise.all([
    deps.images().catch((error: unknown) => {
      console.error("Could not read the receipt email images", error);
      return [];
    }),
    deps.orderQr?.(order.id).catch((error: unknown) => {
      console.error("Could not draw the order QR", error);
      return undefined;
    }),
  ]);
  const inlineImages = qr ? [...logos, qr] : logos;
  const email = renderReceiptEmail(order, { timeZone: deps.timeZone, withQr: Boolean(qr) });
  const sent = await deps.mailer.send({ to, ...email, inlineImages, idempotencyKey });
  return sent.isErr() ? Err(sent.unwrapErr()) : Ok({ to });
}

/** Emails the order's receipt, built from what the order holds now. */
export async function sendReceiptUseCase(
  orderId: string,
  data: SendReceiptRequest,
  deps: ReceiptEmailDeps & { orderRepo: OrderRepo },
): Promise<Result<{ to: string }, SendReceiptError>> {
  const order = await deps.orderRepo.findById(orderId);
  if (!order) return Err(new OrderNotFoundError());
  const to = data.to ?? order.customer.email;
  if (!to) return Err(new ReceiptEmailMissingError());
  return emailReceipt(order, to, deps);
}

export const ReceiptEmailOutcome = z
  .object({
    status: z
      .enum(["sent", "failed", "skipped"])
      .describe("skipped: the order has no customer email."),
    to: z.string().optional(),
    errorCode: z.string().optional().describe("Why it failed, e.g. EMAIL_NOT_CONFIGURED."),
  })
  .openapi("ReceiptEmailOutcome");

export type ReceiptEmailOutcome = z.infer<typeof ReceiptEmailOutcome>;

/**
 * A new order's receipt goes to the customer on its own when they left an email. It never
 * undoes the order: if it can't be sent, it says so and someone can send it from the receipt.
 */
export async function sendNewOrderReceipt(
  order: OrderDetail,
  deps: ReceiptEmailDeps,
): Promise<ReceiptEmailOutcome> {
  const to = order.customer.email;
  if (!to) return { status: "skipped" };
  // Retrying the same order's request doesn't send the receipt twice.
  const sent = await emailReceipt(order, to, deps, `new-order-receipt-${order.id}`);
  return sent.isOk()
    ? { status: "sent", to }
    : { status: "failed", to, errorCode: sent.unwrapErr().code };
}
