import { es } from "react-day-picker/locale";
import { CalendarIcon, ChefHat, Download, Printer, RefreshCw } from "lucide-react";

import { useGetDashboardProduction } from "@/api/generated/dashboard/dashboard";
import type { ProductionLine } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
import { fromDayString, toDayString } from "@/features/orders/orders-search";
import { downloadCsv } from "./dashboard-search";

const dayFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const timeFormatter = new Intl.DateTimeFormat("es-MX", { timeStyle: "short", hour12: false });

type Branch = { id: string; name: string };

const ordersLabel = (count: number) => `${count} ${count === 1 ? "pedido" : "pedidos"}`;

/** Lo que cocina tiene que preparar para las entregas de un día, platillo por platillo. */
export function ProductionCard({
  day,
  branchId,
  branches,
  enabled,
  onDayChange,
  onBranchChange,
}: {
  day: string;
  branchId?: string;
  branches: Branch[];
  enabled: boolean;
  onDayChange: (day: string) => void;
  onBranchChange: (branchId?: string) => void;
}) {
  const query = useGetDashboardProduction<ApiError>(
    { day, branchId },
    { swr: { keepPreviousData: true, enabled } },
  );
  const lines = query.data?.status === 200 ? query.data.data.data : undefined;
  const branchName = branches.find((branch) => branch.id === branchId)?.name;
  const dayLabel = dayFormatter.format(fromDayString(day));

  function exportCsv() {
    if (!lines) return;
    downloadCsv(`produccion-${day}${branchName ? `-${slug(branchName)}` : ""}.csv`, [
      ["Platillo", "Kilos", "Pedidos", "Primera entrega"],
      ...lines.map((line) => [
        line.name,
        formatQuantity(line.quantity),
        line.orders,
        timeFormatter.format(new Date(line.firstDelivery)),
      ]),
    ]);
  }

  return (
    <Card className="gap-4 rounded-lg shadow-xs [--card-spacing:--spacing(6)]">
      <CardHeader className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <CardTitle className="text-base leading-6 font-semibold">
            Lista de producción · {dayLabel}
          </CardTitle>
          <CardDescription className="text-xs">
            Platillos a preparar para las entregas del día
          </CardDescription>
        </div>
        <CardAction className="flex flex-wrap gap-2">
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  variant="outline"
                  className="h-9 bg-background font-normal"
                  aria-label="Día de entrega"
                />
              }
            >
              <CalendarIcon data-icon="inline-start" />
              {dayLabel}
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                mode="single"
                required
                locale={es}
                selected={fromDayString(day)}
                defaultMonth={fromDayString(day)}
                onSelect={(date) => onDayChange(toDayString(date))}
              />
            </PopoverContent>
          </Popover>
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
              <EmptyDescription>No hay pedidos con entrega el {dayLabel}.</EmptyDescription>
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
                  <TableHead className="hidden h-10 w-36 px-3 font-medium text-muted-foreground sm:table-cell">
                    Primera entrega
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines
                  ? lines.map((line) => <ProductionRow key={line.itemId} line={line} />)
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
            onClick={() => printProduction(lines, `Lista de producción · ${dayLabel}`, branchName)}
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

function ProductionRow({ line }: { line: ProductionLine }) {
  return (
    <TableRow>
      <TableCell className="h-[52px] px-3 font-medium whitespace-normal">{line.name}</TableCell>
      <TableCell className="px-3 text-right font-medium tabular-nums">
        {formatQuantity(line.quantity)} kg
      </TableCell>
      <TableCell className="px-3">{ordersLabel(line.orders)}</TableCell>
      <TableCell className="hidden px-3 tabular-nums sm:table-cell">
        {timeFormatter.format(new Date(line.firstDelivery))}
      </TableCell>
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

function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Imprime solo la lista, en una hoja limpia para la cocina. */
function printProduction(lines: ProductionLine[], title: string, branchName?: string) {
  const win = window.open("", "_blank", "width=800,height=900");
  if (!win) return;
  const rows = lines
    .map(
      (line) =>
        `<tr><td>${escapeHtml(line.name)}</td><td class="n">${formatQuantity(line.quantity)} kg</td><td>${ordersLabel(line.orders)}</td><td>${timeFormatter.format(new Date(line.firstDelivery))}</td></tr>`,
    )
    .join("");
  win.document
    .write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
body{font-family:system-ui,sans-serif;color:#09090b;margin:32px}
h1{font-size:20px;margin:0 0 4px}p{color:#71717b;font-size:13px;margin:0 0 20px}
table{width:100%;border-collapse:collapse;font-size:14px}
th{text-align:left;color:#71717b;font-weight:500;background:#f4f4f5}
th,td{padding:10px 12px;border-bottom:1px solid #e4e4e7}.n{text-align:right}
</style></head><body><h1>${escapeHtml(title)}</h1><p>Sucursal: ${escapeHtml(branchName ?? "Todas")}</p>
<table><thead><tr><th>Platillo</th><th class="n">Cantidad</th><th>Pedidos</th><th>Primera entrega</th></tr></thead><tbody>${rows}</tbody></table></body></html>`);
  win.document.close();
  win.focus();
  win.print();
}
