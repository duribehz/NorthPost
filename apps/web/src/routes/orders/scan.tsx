import { createFileRoute } from "@tanstack/react-router";

import { ScanOrderPage } from "@/features/orders/scan-order-page";

export const Route = createFileRoute("/orders/scan")({
  component: ScanOrderPage,
});
