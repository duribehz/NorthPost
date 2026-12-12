import { useState } from "react";
import { Ellipsis, Pencil, Plus, RefreshCw, Trash2, Utensils } from "lucide-react";

import { useGetItems } from "@/api/generated/items/items";
import type { Item } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney } from "@/lib/money";
import { DeleteItemDialog } from "./delete-item-dialog";
import { ItemFormDialog } from "./item-form-dialog";

type FormState = { open: false } | { open: true; item?: Item };

export function MenuPage() {
  const itemsQuery = useGetItems<ApiError>();
  const items = itemsQuery.data?.status === 200 ? itemsQuery.data.data.data : [];
  const [form, setForm] = useState<FormState>({ open: false });
  const [itemToDelete, setItemToDelete] = useState<Item>();

  function openCreate() {
    setForm({ open: true });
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
                <BreadcrumbPage className="text-muted-foreground">Menú</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="text-2xl font-semibold tracking-[-0.5px]">Menú</h1>
          <p className="text-sm text-muted-foreground">
            Platillos disponibles para la temporada y su precio por kilo.
          </p>
        </div>
        <Button size="lg" className="h-9 px-4" onClick={openCreate}>
          <Plus data-icon="inline-start" />
          Nuevo platillo
        </Button>
      </header>

      {itemsQuery.error ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <RefreshCw />
            </EmptyMedia>
            <EmptyTitle>No pudimos cargar el menú</EmptyTitle>
            <EmptyDescription>Revisa tu conexión e inténtalo de nuevo.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void itemsQuery.mutate()}>
              Intentar de nuevo
            </Button>
          </EmptyContent>
        </Empty>
      ) : !itemsQuery.isLoading && items.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Utensils />
            </EmptyMedia>
            <EmptyTitle>El menú está vacío</EmptyTitle>
            <EmptyDescription>
              Agrega el primer platillo para poder capturar pedidos.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={openCreate}>
              <Plus data-icon="inline-start" />
              Nuevo platillo
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <Table>
            <TableHeader className="bg-muted">
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-10 px-3 font-medium text-muted-foreground">
                  Platillo
                </TableHead>
                <TableHead className="h-10 w-32 px-3 text-right font-medium text-muted-foreground">
                  Precio por kilo
                </TableHead>
                <TableHead className="h-10 w-14 px-3">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {itemsQuery.isLoading
                ? Array.from({ length: 4 }, (_, index) => (
                    <TableRow key={index} className="hover:bg-transparent">
                      <TableCell className="h-[52px] px-3">
                        <Skeleton className="h-4 w-48" />
                      </TableCell>
                      <TableCell className="px-3">
                        <Skeleton className="ml-auto h-4 w-20" />
                      </TableCell>
                      <TableCell className="px-3" />
                    </TableRow>
                  ))
                : items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="h-[52px] max-w-0 truncate px-3 font-medium">
                        {item.name}
                      </TableCell>
                      <TableCell className="px-3 text-right font-medium tabular-nums">
                        {formatMoney(item.price)}
                      </TableCell>
                      <TableCell className="px-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Acciones de ${item.name}`}
                              />
                            }
                          >
                            <Ellipsis />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuItem onClick={() => setForm({ open: true, item })}>
                              <Pencil />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => setItemToDelete(item)}
                            >
                              <Trash2 />
                              Eliminar
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ItemFormDialog
        open={form.open}
        item={form.open ? form.item : undefined}
        onOpenChange={(open) => {
          if (!open) setForm({ open: false });
        }}
        onSaved={() => itemsQuery.mutate()}
        onDelete={(item) => {
          setForm({ open: false });
          setItemToDelete(item);
        }}
      />
      <DeleteItemDialog
        item={itemToDelete}
        onOpenChange={(open) => {
          if (!open) setItemToDelete(undefined);
        }}
        onDeleted={() => itemsQuery.mutate()}
      />
    </div>
  );
}
