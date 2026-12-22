import { ChefHat, Download, Printer, RefreshCw } from "lucide-react";

import { useGetDashboardProduction } from "@/api/generated/dashboard/dashboard";
import type { ProductionLine } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatQuantity } from "@/features/orders/order-math";
import { DeliveryRangePicker } from "@/features/orders/delivery-range-picker";
import { fromDayString } from "@/features/orders/orders-search";
import { downloadCsv } from "@/lib/csv";
import { printTable } from "@/lib/print-table";
import { formatSize, formatSizes } from "./production-sizes";

const dayFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const timeFormatter = new Intl.DateTimeFormat("es-MX", { timeStyle: "short", hour12: false });
const dayTimeFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "24/12/2026" o "23/12 – 24/12/2026". */
function periodTitle(from: string, to: string) {
  const start = fromDayString(from);
  const end = fromDayString(to);
  if (from === to) return dayFormatter.format(end);
  const sameYear = start.getFullYear() === end.getFullYear();
  const startLabel = sameYear
    ? `${String(start.getDate()).padStart(2, "0")}/${String(start.getMonth() + 1).padStart(2, "0")}`
    : dayFormatter.format(start);
  return `${startLabel} – ${dayFormatter.format(end)}`;
}

type Branch = { id: string; name: string };

const ordersLabel = (count: number) => `${count} ${count === 1 ? "pedido" : "pedidos"}`;

/** Lo que cocina tiene que preparar para las entregas de un periodo, platillo por platillo. */
export function ProductionCard({
  from,
  to,
  branchId,
  branches,
  enabled,
  onPeriodChange,
  onBranchChange,
}: {
  from: string;
  to: string;
  branchId?: string;
  branches: Branch[];
  enabled: boolean;
  onPeriodChange: (from?: string, to?: string) => void;
  onBranchChange: (branchId?: string) => void;
}) {
  const query = useGetDashboardProduction<ApiError>(
    { from, to, branchId },
    { swr: { keepPreviousData: true, enabled } },
  );
  const lines = query.data?.status === 200 ? query.data.data.data : undefined;
  const branchName = branches.find((branch) => branch.id === branchId)?.name;
  const periodLabel = periodTitle(from, to);
  // Con varios días, la primera entrega lleva también la fecha.
  const deliveryFormatter = from === to ? timeFormatter : dayTimeFormatter;
  const formatDelivery = (line: ProductionLine) =>
    deliveryFormatter.format(new Date(line.firstDelivery));

  function exportCsv() {
    if (!lines) return;
    downloadCsv(
      `produccion-${from === to ? from : `${from}-a-${to}`}${branchName ? `-${slug(branchName)}` : ""}.csv`,
      [
        ["Platillo", "Kilos", "Pedidos", "Desglose", "Primera entrega"],
        ...lines.map((line) => [
          line.name,
          formatQuantity(line.quantity),
          line.orders,
          formatSizes(line.sizes),
          formatDelivery(line),
        ]),
      ],
    );
  }

  return (
    <Card className="gap-4 rounded-lg shadow-xs [--card-spacing:--spacing(6)]">
      <CardHeader className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <CardTitle className="text-base leading-6 font-semibold">
            Lista de producción · {periodLabel}
          </CardTitle>
          <CardDescription className="text-xs">
            Platillos a preparar para las entregas {from === to ? "del día" : "del periodo"}
          </CardDescription>
        </div>
        <CardAction className="flex flex-wrap gap-2">
          <DeliveryRangePicker
            from={from}
            to={to}
            className="w-auto sm:w-auto"
            onChange={onPeriodChange}
          />
          <Select
            value={branchId ?? "all"}
            onValueChange={(value) => onBranchChange(value && value !== "all" ? value : undefined)}
          >
            <SelectTrigger className="h-9 w-48 bg-background" aria-label="Sucursal de producción">
              <SelectValue>{`Sucursal: ${branchName ?? "Todas"}`}</SelectValue>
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
        </CardAction>
      </CardHeader>

      <CardContent>
        {query.error && !lines ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <RefreshCw />
              </EmptyMedia>
              <EmptyTitle>No pudimos cargar la producción</EmptyTitle>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" onClick={() => void query.mutate()}>
                Intentar de nuevo
              </Button>
            </EmptyContent>
          </Empty>
        ) : lines && lines.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ChefHat />
              </EmptyMedia>
              <EmptyTitle>Nada que preparar</EmptyTitle>
              <EmptyDescription>
                {from === to
                  ? `No hay pedidos con entrega el ${periodLabel}.`
                  : `No hay pedidos con entrega del ${periodLabel}.`}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader className="bg-muted">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="h-10 px-3 font-medium text-muted-foreground">
                    Platillo
                  </TableHead>
                  <TableHead className="h-10 w-28 px-3 text-right font-medium text-muted-foreground">
                    Cantidad
                  </TableHead>
                  <TableHead className="h-10 w-28 px-3 font-medium text-muted-foreground">
                    Pedidos
                  </TableHead>
                  <TableHead className="h-10 px-3 font-medium text-muted-foreground">
                    Desglose
                  </TableHead>
                  <TableHead className="hidden h-10 w-36 px-3 font-medium text-muted-foreground sm:table-cell">
                    Primera entrega
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines
                  ? lines.map((line) => (
                      <ProductionRow
                        key={line.itemId}
                        line={line}
                        delivery={formatDelivery(line)}
                      />
                    ))
                  : Array.from({ length: 4 }, (_, index) => (
                      <TableRow key={index} className="hover:bg-transparent">
                        <TableCell className="h-[52px] px-3">
                          <Skeleton className="h-4 w-40" />
                        </TableCell>
                        <TableCell className="px-3">
                          <Skeleton className="ml-auto h-4 w-12" />
                        </TableCell>
                        <TableCell className="px-3">
                          <Skeleton className="h-4 w-16" />
                        </TableCell>
                        <TableCell className="px-3">
                          <Skeleton className="h-5 w-32" />
                        </TableCell>
                        <TableCell className="hidden px-3 sm:table-cell">
                          <Skeleton className="h-4 w-12" />
                        </TableCell>
                      </TableRow>
                    ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      {lines && lines.length > 0 && (
        <CardFooter className="justify-end gap-2 border-t-0 bg-transparent pt-0">
          <Button
            variant="outline"
            className="h-9"
            onClick={() =>
              printProduction(
                lines,
                `Lista de producción · ${periodLabel}`,
                branchName,
                formatDelivery,
              )
            }
          >
            <Printer data-icon="inline-start" />
            Imprimir
          </Button>
          <Button variant="outline" className="h-9" onClick={exportCsv}>
            <Download data-icon="inline-start" />
            Exportar
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}

function ProductionRow({ line, delivery }: { line: ProductionLine; delivery: string }) {
  return (
    <TableRow>
      <TableCell className="h-[52px] px-3 font-medium whitespace-normal">{line.name}</TableCell>
      <TableCell className="px-3 text-right font-medium tabular-nums">
        {formatQuantity(line.quantity)} kg
      </TableCell>
      <TableCell className="px-3">{ordersLabel(line.orders)}</TableCell>
      <TableCell className="px-3 py-2 whitespace-normal">
        <div className="flex flex-wrap gap-1">
          {line.sizes.map((size) => (
            <Badge key={size.quantity} variant="secondary" className="tabular-nums">
              {formatSize(size)}
            </Badge>
          ))}
        </div>
      </TableCell>
      <TableCell className="hidden px-3 tabular-nums sm:table-cell">{delivery}</TableCell>
    </TableRow>
  );
}

function slug(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Imprime solo la lista, en una hoja limpia para la cocina. */
function printProduction(
  lines: ProductionLine[],
  title: string,
  branchName: string | undefined,
  formatDelivery: (line: ProductionLine) => string,
) {
  printTable({
    title,
    subtitle: `Sucursal: ${branchName ?? "Todas"}`,
    columns: [
      { header: "Platillo" },
      { header: "Cantidad", align: "right" },
      { header: "Pedidos" },
      { header: "Desglose" },
      { header: "Primera entrega" },
    ],
    rows: lines.map((line) => [
      line.name,
      `${formatQuantity(line.quantity)} kg`,
      ordersLabel(line.orders),
      formatSizes(line.sizes),
      formatDelivery(line),
    ]),
  });
}
