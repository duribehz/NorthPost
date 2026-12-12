import { ClipboardList } from "lucide-react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

/** Provisional: la sección de pedidos todavía no se construye. */
export function OrdersPage() {
  return (
    <div className="flex w-full flex-col gap-6 p-4 sm:p-8">
      <header className="flex flex-col gap-1">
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
        <p className="text-sm text-muted-foreground">Captura y da seguimiento a los pedidos.</p>
      </header>
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ClipboardList />
          </EmptyMedia>
          <EmptyTitle>Estamos construyendo esta sección</EmptyTitle>
          <EmptyDescription>
            Muy pronto podrás capturar y editar pedidos desde aquí.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  );
}
