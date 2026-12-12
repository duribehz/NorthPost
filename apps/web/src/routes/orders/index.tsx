import { createFileRoute } from "@tanstack/react-router";

import { OrdersPage } from "@/features/orders/orders-page";
import { parseOrdersSearch } from "@/features/orders/orders-search";

export const Route = createFileRoute("/orders/")({
  validateSearch: parseOrdersSearch,
  component: OrdersPage,
});
