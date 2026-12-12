import { createFileRoute } from "@tanstack/react-router";

import { ReceiptPage } from "@/features/orders/receipt-page";

export const Route = createFileRoute("/orders/$orderId_/receipt")({
  component: ReceiptPage,
});
