import { useState } from "react";
import { Pencil, Plus, RefreshCw, Store, Trash2 } from "lucide-react";

import { useGetBranches } from "@/api/generated/branches/branches";
import type { Branch } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { BranchFormDialog } from "./branch-form-dialog";
import { DeleteBranchDialog } from "./delete-branch-dialog";

type FormState = { open: false } | { open: true; branch?: Branch };

export function BranchesPage() {
  const branchesQuery = useGetBranches<ApiError>();
  const branches = branchesQuery.data?.status === 200 ? branchesQuery.data.data.data : [];
  const [form, setForm] = useState<FormState>({ open: false });
  const [branchToDelete, setBranchToDelete] = useState<Branch>();

  function openCreate() {
    setForm({ open: true });
  }

  return (
    <main className="flex w-full flex-col gap-6 p-4 sm:p-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1">
          <Breadcrumb>
            <BreadcrumbList className="text-xs">
              <BreadcrumbItem>NorthPost</BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage className="text-muted-foreground">Sucursales</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="text-2xl font-semibold tracking-[-0.5px]">Sucursales</h1>
          <p className="text-sm text-muted-foreground">
            Administra las sucursales donde se capturan y entregan los pedidos.
          </p>
        </div>
        <Button size="lg" className="h-9 px-4" onClick={openCreate}>
          <Plus data-icon="inline-start" />
          Nueva sucursal
        </Button>
      </header>

      {branchesQuery.isLoading ? (
        <BranchGrid>
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-[124px] rounded-lg" />
          ))}
        </BranchGrid>
      ) : branchesQuery.error ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <RefreshCw />
            </EmptyMedia>
            <EmptyTitle>No pudimos cargar las sucursales</EmptyTitle>
            <EmptyDescription>Revisa tu conexión e inténtalo de nuevo.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void branchesQuery.mutate()}>
              Intentar de nuevo
            </Button>
          </EmptyContent>
        </Empty>
      ) : branches.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Store />
            </EmptyMedia>
            <EmptyTitle>Aún no hay sucursales</EmptyTitle>
            <EmptyDescription>Crea la primera para empezar a asignarle pedidos.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={openCreate}>
              <Plus data-icon="inline-start" />
              Nueva sucursal
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <BranchGrid>
          {branches.map((branch) => (
            <Card
              key={branch.id}
              className="gap-4 rounded-lg shadow-xs [--card-spacing:--spacing(6)]"
            >
              <CardHeader>
                <CardTitle className="truncate text-base font-semibold">{branch.name}</CardTitle>
              </CardHeader>
              <CardFooter className="gap-2 border-t-0 bg-transparent pt-0">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setForm({ open: true, branch })}
                >
                  <Pencil data-icon="inline-start" />
                  Editar
                </Button>
                <Button
                  variant="ghost"
                  className="flex-1"
                  onClick={() => setBranchToDelete(branch)}
                >
                  <Trash2 data-icon="inline-start" />
                  Eliminar
                </Button>
              </CardFooter>
            </Card>
          ))}
        </BranchGrid>
      )}

      <BranchFormDialog
        open={form.open}
        branch={form.open ? form.branch : undefined}
        onOpenChange={(open) => {
          if (!open) setForm({ open: false });
        }}
        onSaved={() => branchesQuery.mutate()}
      />
      <DeleteBranchDialog
        branch={branchToDelete}
        onOpenChange={(open) => {
          if (!open) setBranchToDelete(undefined);
        }}
        onDeleted={() => branchesQuery.mutate()}
      />
    </main>
  );
}

function BranchGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div>;
}
