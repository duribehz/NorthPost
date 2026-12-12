import type { InlineImage } from "@/infrastructure/email/mailer.js";
import { RECEIPT_IMAGES } from "./receipt-email.js";

// Paths are relative to where the API runs (apps/api), like the migrations folder.
const FILES = [
  { contentId: RECEIPT_IMAGES.brandLogo, path: "assets/currucucu-logo.png" },
  { contentId: RECEIPT_IMAGES.appMark, path: "assets/northpost-mark.png" },
];

let images: Promise<InlineImage[]> | undefined;

/** The logos that go inside the receipt email, read once and kept. */
export function receiptImages(): Promise<InlineImage[]> {
  images ??= Promise.all(
    FILES.map(async ({ contentId, path }) => ({
      contentId,
      filename: path.split("/").at(-1)!,
      contentType: "image/png",
      content: await Bun.file(path).bytes(),
    })),
  ).catch((error: unknown) => {
    images = undefined;
    throw error;
  });
  return images;
}
