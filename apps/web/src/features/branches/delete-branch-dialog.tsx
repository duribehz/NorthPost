import { useState } from "react";

import { useDeleteBranchesBranchId } from "@/api/generated/branches/branches";
import type { Branch } from "@/api/generated/models";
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
  BRANCH_IN_USE: "No se puede eliminar porque ya tiene pedidos registrados.",
  BRANCH_NOT_FOUND: "Esta sucursal ya no existe. Recarga la página.",
};

type DeleteBranchDialogProps = {
  branch?: Branch;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => Promise<unknown>;
};

export function DeleteBranchDialog({ branch, onOpenChange, onDeleted }: DeleteBranchDialogProps) {
  return (
    <AlertDialog open={branch !== undefined} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        {branch && (
          <DeleteBranchContent
            key={branch.id}
            branch={branch}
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

function DeleteBranchContent({
  branch,
  onDeleted,
}: {
  branch: Branch;
  onDeleted: () => Promise<void>;
}) {
  const [error, setError] = useState("");
  const remove = useDeleteBranchesBranchId<ApiError>(branch.id);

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
          "No pudimos eliminar la sucursal. Inténtalo de nuevo.",
        ),
      );
    }
  }

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>¿Eliminar {branch.name}?</AlertDialogTitle>
        <AlertDialogDescription>
          Esta acción no se puede deshacer. Solo se pueden eliminar sucursales sin pedidos.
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
