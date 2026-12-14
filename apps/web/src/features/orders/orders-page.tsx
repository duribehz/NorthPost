import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Ellipsis,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  ScanQrCode,
  Search,
  SearchX,
  Store,
  Trash2,
  X,
} from "lucide-react";

import { useGetAuthMe } from "@/api/generated/authentication/authentication";
import { useGetBranches } from "@/api/generated/branches/branches";
import type { OrderListEntry } from "@/api/generated/models";
import { useGetOrders } from "@/api/generated/orders/orders";
import { ApiError } from "@/api/http-client";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Pagination, PaginationContent, PaginationItem } from "@/components/ui/pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatQuantity } from "./order-math";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { DeleteOrderDialog } from "./delete-order-dialog";
import { DeliveryRangePicker } from "./delivery-range-picker";
import {
  ORDER_STATUSES,
  ORDER_STATUS_PLURALS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
} from "./labels";
import { exportOrdersCsv, fetchAllOrders, itemLabel, printOrders } from "./orders-export";
import { deliveryRange, type OrdersSearch } from "./orders-search";
import { OrderStatusBadge, PaymentStatusBadge } from "./status-badge";

const route = getRouteApi("/orders/");
const PAGE_SIZE = 10;
const dayFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const timeFormatter = new Intl.DateTimeFormat("es-MX", { timeStyle: "short", hour12: false });

export function OrdersPage() {
  const search = route.useSearch();
  const navigate = useNavigate({ from: "/orders/" });
  const page = search.page ?? 1;

  const meQuery = useGetAuthMe<ApiError>();
  const isAdmin = meQuery.data?.status === 200 && meQuery.data.data.data.role !== "seller";
  const branchesQuery = useGetBranches<ApiError>();
  const branches = branchesQuery.data?.status === 200 ? branchesQuery.data.data.data : [];
  const filters = {
    search: search.q,
    status: search.status,
    branchId: search.branch,
    paymentStatus: search.payment,
    ...deliveryRange(search.from, search.to),
  };
  const ordersQuery = useGetOrders<ApiError>(
    {
      ...filters,
      page,
      pageSize: PAGE_SIZE,
    },
    // Al cambiar de filtro o de página se queda la tabla anterior hasta que llega la nueva.
    { swr: { keepPreviousData: true } },
  );
  const result = ordersQuery.data?.status === 200 ? ordersQuery.data.data : undefined;
  const orders = result?.data ?? [];
  const total = result?.meta.total ?? 0;
  const statusCounts = result?.meta.statusCounts;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const [orderToDelete, setOrderToDelete] = useState<OrderListEntry>();

  /** Cambia filtros y regresa a la primera página. */
  function setFilters(changes: Partial<OrdersSearch>) {
    void navigate({ search: (prev) => ({ ...prev, ...changes, page: undefined }), replace: true });
  }
  const goToPage = (next: number) =>
    void navigate({ search: (prev) => ({ ...prev, page: next > 1 ? next : undefined }) });

  // Si se borra el último pedido de la última página, se pasa a la anterior.
  useEffect(() => {
    if (result && page > pageCount) goToPage(pageCount);
  });

  const hasFilters = Boolean(search.q || search.branch || search.payment || search.from);
  const allCount = statusCounts
    ? ORDER_STATUSES.reduce((sum, status) => sum + statusCounts[status], 0)
    : undefined;
  const isFirstLoad = ordersQuery.isLoading && !result;
  const [busy, setBusy] = useState<"print" | "export">();

  /** Imprime o exporta todos los pedidos que cumplen los filtros, no solo esta página. */
  async function runAll(action: "print" | "export") {
    setBusy(action);
    try {
      const all = await fetchAllOrders(filters);
      if (action === "export") {
        exportOrdersCsv(
          all,
          `pedidos-${search.from ?? "todos"}${search.to && search.to !== search.from ? `-a-${search.to}` : ""}.csv`,
        );
      } else {
        const branchName = branches.find((branch) => branch.id === search.branch)?.name;
        printOrders(
          all,
          [
            search.from &&
              `Entrega: ${search.from}${search.to && search.to !== search.from ? ` a ${search.to}` : ""}`,
            `Sucursal: ${branchName ?? "Todas"}`,
            search.status && ORDER_STATUS_PLURALS[search.status],
            search.payment && `Pago: ${PAYMENT_STATUS_LABELS[search.payment]}`,
            search.q && `Búsqueda: "${search.q}"`,
            `${all.length} ${all.length === 1 ? "pedido" : "pedidos"}`,
          ]
            .filter(Boolean)
            .join(" · "),
        );
      }
    } catch {
      toast.error("No pudimos cargar los pedidos", {
        description: "Revisa tu conexión e inténtalo de nuevo.",
      });
    } finally {
      setBusy(undefined);
    }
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
                <BreadcrumbPage className="text-muted-foreground">Pedidos</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="text-2xl font-semibold tracking-[-0.5px]">Pedidos</h1>
          <p className="text-sm text-muted-foreground">
            Consulta, filtra y da seguimiento a los pedidos de cenas navideñas.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/orders/scan"
            className={cn(buttonVariants({ variant: "outline" }), "h-9 bg-background px-4")}
          >
            <ScanQrCode data-icon="inline-start" />
            Escanear
          </Link>
          <Button
            variant="outline"
            className="h-9 bg-background px-4"
            disabled={busy !== undefined || total === 0}
            onClick={() => void runAll("print")}
          >
            {busy === "print" ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Printer data-icon="inline-start" />
            )}
            Imprimir
          </Button>
          <Button
            variant="outline"
            className="h-9 bg-background px-4"
            disabled={busy !== undefined || total === 0}
            onClick={() => void runAll("export")}
          >
            {busy === "export" ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Download data-icon="inline-start" />
            )}
            Exportar
          </Button>
          <Link to="/orders/new" className={cn(buttonVariants({ size: "lg" }), "h-9 px-4")}>
            <Plus data-icon="inline-start" />
            Nuevo pedido
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
        <StatusChip
          label="Todos"
          count={allCount}
          active={!search.status}
          onClick={() => setFilters({ status: undefined })}
        />
        {ORDER_STATUSES.map((status) => (
          <StatusChip
            key={status}
            label={ORDER_STATUS_PLURALS[status]}
            count={statusCounts?.[status]}
            active={search.status === status}
            onClick={() => setFilters({ status })}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={search.q ?? ""} onSearch={(q) => setFilters({ q: q || undefined })} />
        <Select
          value={search.branch ?? "all"}
          onValueChange={(value) =>
            setFilters({ branch: value && value !== "all" ? value : undefined })
          }
        >
          <SelectTrigger className="w-full bg-background sm:w-48" aria-label="Sucursal">
            <SelectValue>
              {search.branch
                ? `Sucursal: ${branches.find((branch) => branch.id === search.branch)?.name ?? "…"}`
                : "Sucursal: Todas"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas</SelectItem>
            {branches.map((branch) => (
              <SelectItem key={branch.id} value={branch.id}>
                {branch.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={search.payment ?? "all"}
          onValueChange={(value) =>
            setFilters({
              payment: PAYMENT_STATUSES.find((status) => status === value),
            })
          }
        >
          <SelectTrigger className="w-full bg-background sm:w-52" aria-label="Pago">
            <SelectValue>
              {search.payment ? `Pago: ${PAYMENT_STATUS_LABELS[search.payment]}` : "Pago: Todos"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            {PAYMENT_STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {PAYMENT_STATUS_LABELS[status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DeliveryRangePicker
          from={search.from}
          to={search.to}
          onChange={(from, to) => setFilters({ from, to })}
        />
        {hasFilters && (
          <Button
            variant="ghost"
            className="h-9"
            onClick={() =>
              setFilters({
                q: undefined,
                branch: undefined,
                payment: undefined,
                from: undefined,
                to: undefined,
              })
            }
          >
            <X data-icon="inline-start" />
            Limpiar
          </Button>
        )}
      </div>

      {ordersQuery.error && !result ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <RefreshCw />
            </EmptyMedia>
            <EmptyTitle>No pudimos cargar los pedidos</EmptyTitle>
            <EmptyDescription>Revisa tu conexión e inténtalo de nuevo.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void ordersQuery.mutate()}>
              Intentar de nuevo
            </Button>
          </EmptyContent>
        </Empty>
      ) : !isFirstLoad && total === 0 && !hasFilters && !search.status ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ClipboardList />
            </EmptyMedia>
            <EmptyTitle>Aún no hay pedidos</EmptyTitle>
            <EmptyDescription>Cuando captures el primero aparecerá aquí.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link to="/orders/new" className={buttonVariants({ variant: "outline" })}>
              <Plus data-icon="inline-start" />
              Nuevo pedido
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <Table>
            <TableHeader className="bg-muted">
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-10 px-3 font-medium text-muted-foreground md:w-44">
                  Cliente
                </TableHead>
                <TableHead className="hidden h-10 px-3 font-medium text-muted-foreground md:table-cell">
                  Artículos
                </TableHead>
                <TableHead className="hidden h-10 w-36 px-3 font-medium text-muted-foreground lg:table-cell">
                  Sucursal
                </TableHead>
                <TableHead className="hidden h-10 w-32 px-3 font-medium text-muted-foreground sm:table-cell">
                  Entrega
                </TableHead>
                <TableHead className="h-10 w-32 px-3 text-right font-medium text-muted-foreground">
                  Total
                </TableHead>
                <TableHead className="hidden h-10 w-36 px-3 font-medium text-muted-foreground md:table-cell">
                  Pago
                </TableHead>
                <TableHead className="hidden h-10 w-36 px-3 font-medium text-muted-foreground md:table-cell">
                  Estado
                </TableHead>
                <TableHead className="h-10 w-14 px-3">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody
              className={cn(ordersQuery.isValidating && result && "opacity-60 transition-opacity")}
            >
              {isFirstLoad ? (
                Array.from({ length: 5 }, (_, index) => (
                  <TableRow key={index} className="hover:bg-transparent">
                    <TableCell className="h-[52px] px-3">
                      <Skeleton className="h-4 w-40" />
                    </TableCell>
                    <TableCell className="hidden px-3 md:table-cell">
                      <Skeleton className="h-4 w-44" />
                    </TableCell>
                    <TableCell className="hidden px-3 lg:table-cell">
                      <Skeleton className="h-4 w-24" />
                    </TableCell>
                    <TableCell className="hidden px-3 sm:table-cell">
                      <Skeleton className="h-4 w-20" />
                    </TableCell>
                    <TableCell className="px-3">
                      <Skeleton className="ml-auto h-4 w-20" />
                    </TableCell>
                    <TableCell className="hidden px-3 md:table-cell">
                      <Skeleton className="h-5 w-24" />
                    </TableCell>
                    <TableCell className="hidden px-3 md:table-cell">
                      <Skeleton className="h-5 w-24" />
                    </TableCell>
                    <TableCell className="px-3" />
                  </TableRow>
                ))
              ) : orders.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={8} className="p-0">
                    <Empty className="py-10">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <SearchX />
                        </EmptyMedia>
                        <EmptyTitle>Ningún pedido coincide</EmptyTitle>
                        <EmptyDescription>Prueba con otros filtros o límpialos.</EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  </TableCell>
                </TableRow>
              ) : (
                orders.map((order) => (
                  <OrderRow
                    key={order.id}
                    order={order}
                    isAdmin={isAdmin}
                    onDelete={() => setOrderToDelete(order)}
                  />
                ))
              )}
            </TableBody>
          </Table>
          {total > 0 && (
            <div className="flex flex-col items-center gap-3 border-t px-4 py-3 sm:flex-row">
              <p className="flex-1 text-sm text-muted-foreground">
                Mostrando {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} de{" "}
                {total} {total === 1 ? "pedido" : "pedidos"}
              </p>
              {pageCount > 1 && (
                <PageButtons
                  page={Math.min(page, pageCount)}
                  pageCount={pageCount}
                  onPage={goToPage}
                />
              )}
            </div>
          )}
        </div>
      )}

      <DeleteOrderDialog
        order={orderToDelete}
        onOpenChange={(open) => {
          if (!open) setOrderToDelete(undefined);
        }}
        onDeleted={() => ordersQuery.mutate()}
      />
    </div>
  );
}

function OrderRow({
  order,
  isAdmin,
  onDelete,
}: {
  order: OrderListEntry;
  isAdmin: boolean;
  onDelete: () => void;
}) {
  const delivery = new Date(order.deliveryDate);
  return (
    <TableRow>
      <TableCell className="h-[52px] max-w-0 px-3">
        <div className="flex flex-col">
          <Link
            to="/orders/$orderId"
            params={{ orderId: order.id }}
            className="truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
          >
            {order.customer.name}
          </Link>
          <span className="hidden truncate text-xs text-muted-foreground sm:block">
            {order.customer.phone ?? "Sin teléfono"}
            <span className="lg:hidden"> · {order.branch.name}</span>
          </span>
          {/* En móvil no cabe la columna Entrega: la fecha va bajo el nombre. */}
          <span className="truncate text-xs text-muted-foreground tabular-nums sm:hidden">
            {dayFormatter.format(delivery)} · Recoge {timeFormatter.format(delivery)} ·{" "}
            {order.branch.name}
          </span>
          {/* Sin la columna Artículos, van resumidos bajo el nombre. */}
          <span className="text-xs whitespace-normal text-muted-foreground md:hidden">
            {order.items.map(itemLabel).join(", ")}
          </span>
        </div>
      </TableCell>
      <TableCell className="hidden px-3 md:table-cell">
        <OrderItems items={order.items} />
      </TableCell>
      <TableCell className="hidden max-w-0 px-3 lg:table-cell">
        <span className="flex items-center gap-1.5 font-medium">
          <Store aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{order.branch.name}</span>
        </span>
      </TableCell>
      <TableCell className="hidden px-3 sm:table-cell">
        <div className="flex flex-col">
          <span className="font-medium tabular-nums">{dayFormatter.format(delivery)}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            Recoge{" "}
            <span className="font-medium text-foreground">{timeFormatter.format(delivery)}</span>
          </span>
        </div>
      </TableCell>
      <TableCell className="px-3 text-right">
        <div className="flex flex-col">
          <span className="font-medium tabular-nums">{formatMoney(order.total)}</span>
          {order.balance > 0 && order.balance < order.total && (
            <span className="hidden text-xs text-muted-foreground tabular-nums md:inline">
              Debe {formatMoney(order.balance)}
            </span>
          )}
          {/* En pantallas chicas la columna Pago se oculta; el estado va bajo el total. */}
          <span className="mt-0.5 md:hidden">
            <PaymentStatusBadge status={order.paymentStatus} />
          </span>
        </div>
      </TableCell>
      <TableCell className="hidden px-3 md:table-cell">
        <PaymentStatusBadge status={order.paymentStatus} />
      </TableCell>
      <TableCell className="hidden px-3 md:table-cell">
        <OrderStatusBadge status={order.status} />
      </TableCell>
      <TableCell className="px-3 text-right">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Acciones del pedido de ${order.customer.name}`}
              />
            }
          >
            <Ellipsis />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              render={<Link to="/orders/$orderId" params={{ orderId: order.id }} />}
            >
              <Pencil />
              {order.status === "delivered" ? "Ver" : "Editar"}
            </DropdownMenuItem>
            <DropdownMenuItem
              render={<Link to="/orders/$orderId/receipt" params={{ orderId: order.id }} />}
            >
              <ReceiptText />
              Recibo
            </DropdownMenuItem>
            {isAdmin && order.status !== "delivered" && (
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <Trash2 />
                Eliminar
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}

function StatusChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number | undefined;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant={active ? "default" : "outline"}
      size="sm"
      aria-pressed={active}
      className={cn("rounded-full px-3 text-xs", !active && "bg-background")}
      onClick={onClick}
    >
      {label}
      {count !== undefined && (
        <span className={cn("font-normal tabular-nums", !active && "text-muted-foreground")}>
          {count}
        </span>
      )}
    </Button>
  );
}

/** Busca mientras se escribe, sin pedir al servidor en cada tecla. */
function SearchInput({ value, onSearch }: { value: string; onSearch: (value: string) => void }) {
  const [text, setText] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  // Si la URL cambia por fuera (p. ej. "Limpiar"), el campo la sigue.
  if (value !== lastValue) {
    setLastValue(value);
    setText(value);
  }

  useEffect(() => {
    if (text.trim() === value) return;
    const timeout = setTimeout(() => onSearch(text.trim()), 300);
    return () => clearTimeout(timeout);
  }, [text, value, onSearch]);

  return (
    <InputGroup className="w-full bg-background sm:w-72">
      <InputGroupAddon>
        <Search />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={100}
        placeholder="Buscar por cliente o teléfono…"
        aria-label="Buscar pedidos"
      />
    </InputGroup>
  );
}

/** Primera, última, la actual y sus vecinas; el resto se resume con "…". */
function pagesToShow(page: number, pageCount: number) {
  const pages = new Set([1, pageCount, page - 1, page, page + 1]);
  const sorted = [...pages]
    .filter((value) => value >= 1 && value <= pageCount)
    .toSorted((a, b) => a - b);
  const result: (number | "gap")[] = [];
  for (const value of sorted) {
    const previous = result.at(-1);
    if (typeof previous === "number" && value - previous > 1) result.push("gap");
    result.push(value);
  }
  return result;
}

function PageButtons({
  page,
  pageCount,
  onPage,
}: {
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
}) {
  return (
    <Pagination className="mx-0 w-auto">
      <PaginationContent>
        <PaginationItem>
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <ChevronLeft data-icon="inline-start" />
            Anterior
          </Button>
        </PaginationItem>
        {pagesToShow(page, pageCount).map((value, index) => (
          <PaginationItem
            key={value === "gap" ? `gap-${index}` : value}
            className="hidden sm:block"
          >
            {value === "gap" ? (
              <span className="px-2 text-muted-foreground">…</span>
            ) : (
              <Button
                variant={value === page ? "outline" : "ghost"}
                size="icon-sm"
                aria-current={value === page ? "page" : undefined}
                aria-label={`Página ${value}`}
                onClick={() => onPage(value)}
              >
                {value}
              </Button>
            )}
          </PaginationItem>
        ))}
        <PaginationItem>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pageCount}
            onClick={() => onPage(page + 1)}
          >
            Siguiente
            <ChevronRight data-icon="inline-end" />
          </Button>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

/** Todos los platillos del pedido, con sus kilos. */
function OrderItems({ items }: { items: OrderListEntry["items"] }) {
  return (
    <ul className="flex flex-col gap-0.5 py-1 text-sm">
      {items.map((item) => (
        <li key={item.itemId} className="flex gap-2">
          <span className="min-w-0 flex-1 whitespace-normal">{item.name}</span>
          <span className="shrink-0 font-medium tabular-nums">
            {formatQuantity(item.quantity)} kg
          </span>
        </li>
      ))}
    </ul>
  );
}
