import { useState } from "react";

import { useDeleteOrdersOrderId } from "@/api/generated/orders/orders";
import type { OrderSummary } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { getApiErrorMessage } from "@/lib/api-error";

const errorMessages: Record<string, string> = {
  ORDER_NOT_FOUND: "Este pedido ya no existe. Recarga la página.",
  FORBIDDEN: "Solo los administradores pueden eliminar pedidos.",
  ORDER_DELIVERED: "Un pedido entregado no se puede eliminar.",
};

type DeleteOrderDialogProps = {
  order?: OrderSummary;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => Promise<unknown>;
};

export function DeleteOrderDialog({ order, onOpenChange, onDeleted }: DeleteOrderDialogProps) {
  return (
    <AlertDialog open={order !== undefined} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        {order && (
          <DeleteOrderContent
            key={order.id}
            order={order}
            onDeleted={async () => {
              await onDeleted();
              onOpenChange(false);
            }}
          />
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DeleteOrderContent({
  order,
  onDeleted,
}: {
  order: OrderSummary;
  onDeleted: () => Promise<void>;
}) {
  const [error, setError] = useState("");
  const remove = useDeleteOrdersOrderId<ApiError>(order.id);

  async function handleDelete() {
    setError("");
    try {
      await remove.trigger();
      await onDeleted();
    } catch (cause) {
      setError(
        getApiErrorMessage(
          cause,
          errorMessages,
          "No pudimos eliminar el pedido. Inténtalo de nuevo.",
        ),
      );
    }
  }

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>¿Eliminar el pedido de {order.customer.name}?</AlertDialogTitle>
        <AlertDialogDescription>
          Se borran también sus platillos y pagos registrados. Esta acción no se puede deshacer.
        </AlertDialogDescription>
      </AlertDialogHeader>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <AlertDialogFooter>
        <AlertDialogCancel>Cancelar</AlertDialogCancel>
        <Button
          variant="destructive"
          disabled={remove.isMutating}
          onClick={() => void handleDelete()}
        >
          {remove.isMutating && <Spinner data-icon="inline-start" />}
          Eliminar
        </Button>
      </AlertDialogFooter>
    </>
  );
}
