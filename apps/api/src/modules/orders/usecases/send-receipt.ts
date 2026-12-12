import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import type { Mailer, SendEmailError } from "@/infrastructure/email/mailer.js";
import { renderReceiptEmail } from "../emails/receipt-email.js";
import type { receiptImages } from "../emails/receipt-images.js";
import { OrderNotFoundError } from "../entities/order.js";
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

/** Emails the order's receipt, built from what the order holds now. */
export async function sendReceiptUseCase(
  orderId: string,
  data: SendReceiptRequest,
  deps: {
    orderRepo: OrderRepo;
    mailer: Mailer;
    images: typeof receiptImages;
    timeZone: string;
  },
): Promise<Result<{ to: string }, SendReceiptError>> {
  const order = await deps.orderRepo.findById(orderId);
  if (!order) return Err(new OrderNotFoundError());
  const to = data.to ?? order.customer.email;
  if (!to) return Err(new ReceiptEmailMissingError());

  const email = renderReceiptEmail(order, { timeZone: deps.timeZone });
  // Without the logos the receipt still says everything it has to: send it anyway.
  const inlineImages = await deps.images().catch((error: unknown) => {
    console.error("Could not read the receipt email images", error);
    return [];
  });
  const sent = await deps.mailer.send({ to, ...email, inlineImages });
  return sent.isErr() ? Err(sent.unwrapErr()) : Ok({ to });
}
