import { useState } from "react";

import { useDeleteItemsItemId } from "@/api/generated/items/items";
import type { Item } from "@/api/generated/models";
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
  ITEM_IN_USE: "No se puede eliminar porque ya aparece en pedidos registrados.",
  ITEM_NOT_FOUND: "Este platillo ya no existe. Recarga la página.",
};

type DeleteItemDialogProps = {
  item?: Item;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => Promise<unknown>;
};

export function DeleteItemDialog({ item, onOpenChange, onDeleted }: DeleteItemDialogProps) {
  return (
    <AlertDialog open={item !== undefined} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        {item && (
          <DeleteItemContent
            key={item.id}
            item={item}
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

function DeleteItemContent({ item, onDeleted }: { item: Item; onDeleted: () => Promise<void> }) {
  const [error, setError] = useState("");
  const remove = useDeleteItemsItemId<ApiError>(item.id);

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
          "No pudimos eliminar el platillo. Inténtalo de nuevo.",
        ),
      );
    }
  }

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>¿Eliminar {item.name}?</AlertDialogTitle>
        <AlertDialogDescription>
          Esta acción no se puede deshacer. Solo se pueden eliminar platillos que no estén en ningún
          pedido.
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
