import { createFileRoute } from "@tanstack/react-router";

import { DashboardPage } from "@/features/dashboard/dashboard-page";
import { parseDashboardSearch } from "@/features/dashboard/dashboard-search";

export const Route = createFileRoute("/")({
  validateSearch: parseDashboardSearch,
  component: DashboardPage,
});
