import { createFileRoute } from "@tanstack/react-router";

import { MenuPage } from "@/features/menu/menu-page";

export const Route = createFileRoute("/menu")({
  component: MenuPage,
});
