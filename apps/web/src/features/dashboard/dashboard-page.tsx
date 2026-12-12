import { useMemo } from "react";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import {
  Banknote,
  CircleCheck,
  ClipboardList,
  Clock,
  Download,
  Plus,
  RefreshCw,
  TrendingUp,
  Truck,
  type LucideIcon,
} from "lucide-react";

import { useGetAuthMe } from "@/api/generated/authentication/authentication";
import { useGetBranches } from "@/api/generated/branches/branches";
import { useGetDashboardSummary } from "@/api/generated/dashboard/dashboard";
import type { DashboardSummary } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { canAccessPath } from "@/features/auth/roles";
import { DeliveryRangePicker } from "@/features/orders/delivery-range-picker";
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from "@/features/orders/labels";
import { formatQuantity } from "@/features/orders/order-math";
import { fromDayString } from "@/features/orders/orders-search";
import { ORDER_STATUS_COLORS } from "@/features/orders/status-badge";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  downloadCsv,
  percentOf,
  resolvePeriod,
  todayString,
  type DashboardSearch,
} from "./dashboard-search";
import { ProductionCard } from "./production-card";

const route = getRouteApi("/");
const shortDayFormatter = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });
const monthFormatter = new Intl.DateTimeFormat("es-MX", { month: "long" });

/** "18 al 24 de diciembre" o "29 de noviembre al 2 de diciembre". */
function periodLabel(from: string, to: string) {
  const start = fromDayString(from);
  const end = fromDayString(to);
  if (from === to) return `${end.getDate()} de ${monthFormatter.format(end)}`;
  const sameMonth =
    start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  return sameMonth
    ? `${start.getDate()} al ${end.getDate()} de ${monthFormatter.format(end)}`
    : `${start.getDate()} de ${monthFormatter.format(start)} al ${end.getDate()} de ${monthFormatter.format(end)}`;
}

export function DashboardPage() {
  const search = route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const today = useMemo(() => new Date(), []);
  const { from, to } = resolvePeriod(search, today);
  const productionDay = search.day ?? todayString(today);
  const productionBranch = search.kitchen === "all" ? undefined : (search.kitchen ?? search.branch);

  // Al mandar a un vendedor a su sección, la página alcanza a montarse un instante: sin la
  // sesión confirmada no se pide nada que su rol no puede ver.
  const meQuery = useGetAuthMe<ApiError>();
  const canSee = meQuery.data?.status === 200 && canAccessPath(meQuery.data.data.data.role, "/");

  const branchesQuery = useGetBranches<ApiError>();
  const branches = branchesQuery.data?.status === 200 ? branchesQuery.data.data.data : [];
  const branchName = branches.find((branch) => branch.id === search.branch)?.name;
  const summaryQuery = useGetDashboardSummary<ApiError>(
    { from, to, branchId: search.branch },
    { swr: { keepPreviousData: true, enabled: canSee } },
  );
  const summary = summaryQuery.data?.status === 200 ? summaryQuery.data.data.data : undefined;

  function setSearch(changes: Partial<DashboardSearch>) {
    void navigate({ search: (prev) => ({ ...prev, ...changes }), replace: true });
  }

  function exportSummary() {
    if (!summary) return;
    const { totals } = summary;
    const money = (cents: number) => (cents / 100).toFixed(2);
    downloadCsv(`dashboard-${from}-a-${to}.csv`, [
      ["Periodo de entrega", `${from} a ${to}`],
      ["Sucursal", branchName ?? "Todas"],
      [],
      ["Indicador", "Valor"],
      ["Pedidos totales", totals.orders],
      ["Pedidos entregados", totals.delivered],
      ["Pedidos por entregar", totals.orders - totals.delivered],
      ["Ventas totales", money(totals.sales)],
      ["Ticket promedio", money(totals.orders ? Math.round(totals.sales / totals.orders) : 0)],
      ["Pagos recibidos", totals.paymentsCount],
      ["Monto recibido", money(totals.paidAmount)],
      ["Pedidos con saldo", totals.ordersWithBalance],
      ["Saldo pendiente", money(totals.balanceAmount)],
      [],
      ["Día de entrega", "Pedidos"],
      ...summary.byDay.map((day) => [day.day, day.orders]),
      [],
      ["Platillo", "Kilos vendidos"],
      ...summary.topItems.map((item) => [item.name, formatQuantity(item.quantity)]),
    ]);
  }

  return (
    <div className="flex w-full flex-col gap-6 p-4 sm:p-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1">
          <Breadcrumb>
            <BreadcrumbList className="text-xs">
              <BreadcrumbItem>NorthPost</BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage className="text-muted-foreground">Dashboard</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="text-2xl font-semibold tracking-[-0.5px]">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Resumen de la temporada navideña {fromDayString(to).getFullYear()}: pedidos, ventas y
            pagos.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="h-9 bg-background px-4"
            disabled={!summary}
            onClick={exportSummary}
          >
            <Download data-icon="inline-start" />
            Exportar
          </Button>
          <Link to="/orders/new" className={cn(buttonVariants({ size: "lg" }), "h-9 px-4")}>
            <Plus data-icon="inline-start" />
            Nuevo pedido
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={search.branch ?? "all"}
          onValueChange={(value) =>
            setSearch({ branch: value && value !== "all" ? value : undefined })
          }
        >
          <SelectTrigger className="h-9 w-full bg-background sm:w-56" aria-label="Sucursal">
            <SelectValue>{branchName ?? "Todas las sucursales"}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las sucursales</SelectItem>
            {branches.map((branch) => (
              <SelectItem key={branch.id} value={branch.id}>
                {branch.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DeliveryRangePicker
          from={from}
          to={to}
          className="sm:w-56"
          onChange={(start, end) => setSearch({ from: start, to: end })}
        />
      </div>

      {summaryQuery.error && !summary ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <RefreshCw />
            </EmptyMedia>
            <EmptyTitle>No pudimos cargar el resumen</EmptyTitle>
            <EmptyDescription>Revisa tu conexión e inténtalo de nuevo.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void summaryQuery.mutate()}>
              Intentar de nuevo
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div
          className={cn(
            "flex flex-col gap-6",
            summaryQuery.isValidating && summary && "opacity-60 transition-opacity",
          )}
        >
          <Kpis summary={summary} />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px] xl:items-start">
            <OrdersByDay summary={summary} from={from} to={to} />
            <StatusDistribution summary={summary} />
          </div>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px] xl:items-start">
        <ProductionCard
          day={productionDay}
          branchId={productionBranch}
          branches={branches}
          enabled={canSee}
          onDayChange={(day) => setSearch({ day })}
          onBranchChange={(branchId) => setSearch({ kitchen: branchId ?? "all" })}
        />
        {!(summaryQuery.error && !summary) && <TopItems summary={summary} />}
      </div>
    </div>
  );
}

function Kpis({ summary }: { summary?: DashboardSummary }) {
  const totals = summary?.totals;
  const pending = totals ? totals.orders - totals.delivered : 0;
  const cards: { label: string; icon: LucideIcon; value?: string; hint?: string }[] = [
    {
      label: "Pedidos totales",
      icon: ClipboardList,
      value: totals && String(totals.orders),
      hint: "Con entrega en el periodo",
    },
    {
      label: "Pedidos entregados",
      icon: Truck,
      value: totals && String(totals.delivered),
      hint: totals && `${percentOf(totals.delivered, totals.orders)} del total`,
    },
    {
      label: "Pedidos por entregar",
      icon: Clock,
      value: totals && String(pending),
      hint: totals && `${percentOf(pending, totals.orders)} del total`,
    },
    {
      label: "Ventas totales",
      icon: TrendingUp,
      value: totals && formatMoney(totals.sales),
      hint:
        totals &&
        `Ticket promedio ${formatMoney(totals.orders ? Math.round(totals.sales / totals.orders) : 0)}`,
    },
    {
      label: "Pagos recibidos",
      icon: CircleCheck,
      value: totals && `${totals.paymentsCount} · ${formatMoney(totals.paidAmount)}`,
      hint: totals && `${percentOf(totals.paidAmount, totals.sales)} del total vendido`,
    },
    {
      label: "Pagos pendientes",
      icon: Banknote,
      value: totals && `${totals.ordersWithBalance} · ${formatMoney(totals.balanceAmount)}`,
      hint: "Incluye anticipos con saldo",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {cards.map(({ label, icon: Icon, value, hint }) => (
        <Card key={label} className="gap-2 shadow-xs [--card-spacing:--spacing(6)]">
          <CardHeader className="flex items-center">
            <CardDescription className="flex-1 font-medium">{label}</CardDescription>
            <Icon className="size-4 text-muted-foreground" aria-hidden />
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {value === undefined ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <p className="text-[28px] leading-8 font-bold tracking-[-0.5px] tabular-nums">
                {value}
              </p>
            )}
            <div className="text-xs text-muted-foreground">
              {hint ?? <Skeleton className="h-4 w-24" />}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function ChartCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="gap-4 rounded-lg shadow-xs [--card-spacing:--spacing(6)]">
      <CardHeader>
        <CardTitle className="text-base leading-6 font-semibold">{title}</CardTitle>
        <CardDescription className="text-xs">
          {description ?? <Skeleton className="h-4 w-32" />}
        </CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function NoData({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex h-full min-h-24 items-center justify-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

/** Barras por día de entrega; el día más cargado en rojo. */
function OrdersByDay({
  summary,
  from,
  to,
}: {
  summary?: DashboardSummary;
  from: string;
  to: string;
}) {
  const days = summary?.byDay ?? [];
  const max = Math.max(0, ...days.map((day) => day.orders));
  // Con muchos días no caben "18 dic" ni los números: queda el día del mes y el total al pasar.
  const compact = days.length > 14;

  return (
    <ChartCard title="Pedidos por día" description={`Fecha de entrega · ${periodLabel(from, to)}`}>
      {!summary ? (
        <Skeleton className="h-56 w-full" />
      ) : max === 0 ? (
        <div className="h-56">
          <NoData>Sin pedidos en este periodo.</NoData>
        </div>
      ) : (
        <div
          className={cn("flex h-56 items-stretch", compact ? "gap-0.5 sm:gap-1" : "gap-2 sm:gap-4")}
        >
          {days.map((day, index) => {
            const label = shortDayFormatter.format(fromDayString(day.day));
            const isPeak = day.orders === max;
            return (
              <div
                key={day.day}
                className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
                title={`${label}: ${day.orders} ${day.orders === 1 ? "pedido" : "pedidos"}`}
              >
                <div className="flex w-full flex-1 flex-col items-center justify-end gap-1.5">
                  {(!compact || isPeak) && (
                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
                      {day.orders}
                    </span>
                  )}
                  <div
                    className={cn(
                      "w-full max-w-11 rounded-t-[4px]",
                      day.orders === 0 ? "bg-muted" : isPeak ? "bg-primary" : "bg-amber-500",
                    )}
                    style={{ height: day.orders === 0 ? 2 : `${(day.orders / max) * 80}%` }}
                  />
                </div>
                <span
                  className={cn(
                    "whitespace-nowrap text-muted-foreground",
                    compact ? "text-[10px] leading-4" : "text-xs",
                    // En pantallas chicas no caben todos: uno de cada cinco y el último.
                    compact &&
                      index % 5 !== 0 &&
                      index !== days.length - 1 &&
                      "invisible sm:visible",
                  )}
                >
                  {compact ? fromDayString(day.day).getDate() : label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </ChartCard>
  );
}

function StatusDistribution({ summary }: { summary?: DashboardSummary }) {
  const total = summary?.totals.orders ?? 0;
  return (
    <ChartCard
      title="Distribución de estados"
      description={summary && `${total} ${total === 1 ? "pedido" : "pedidos"} en total`}
    >
      {!summary ? (
        <Skeleton className="h-28 w-full" />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted">
            {ORDER_STATUSES.map((status) =>
              summary.statusCounts[status] > 0 ? (
                <div
                  key={status}
                  className={ORDER_STATUS_COLORS[status]}
                  style={{ flexGrow: summary.statusCounts[status] }}
                />
              ) : null,
            )}
          </div>
          <ul className="flex flex-col gap-2">
            {ORDER_STATUSES.map((status) => (
              <li key={status} className="flex items-center gap-2 text-sm">
                <span
                  aria-hidden
                  className={cn("size-2 rounded-full", ORDER_STATUS_COLORS[status])}
                />
                <span className="flex-1">{ORDER_STATUS_LABELS[status]}</span>
                <span className="font-medium tabular-nums">{summary.statusCounts[status]}</span>
                <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
                  {percentOf(summary.statusCounts[status], total)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartCard>
  );
}

function TopItems({ summary }: { summary?: DashboardSummary }) {
  const items = summary?.topItems ?? [];
  const max = Math.max(0, ...items.map((item) => item.quantity));
  return (
    <ChartCard
      title="Productos más vendidos"
      description={summary && "Kilos vendidos en el periodo"}
    >
      {!summary ? (
        <Skeleton className="h-64 w-full" />
      ) : items.length === 0 ? (
        <NoData>Aún no hay ventas en este periodo.</NoData>
      ) : (
        <ul className="flex flex-col gap-4">
          {items.map((item) => (
            <li key={item.itemId} className="flex flex-col gap-1.5">
              <div className="flex gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <span className="font-medium tabular-nums">{formatQuantity(item.quantity)} kg</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${(item.quantity / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}
