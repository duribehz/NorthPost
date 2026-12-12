import { createFileRoute } from "@tanstack/react-router";

import { EditOrderPage } from "@/features/orders/edit-order-page";

export const Route = createFileRoute("/orders/$orderId")({
  component: EditOrderPage,
});
