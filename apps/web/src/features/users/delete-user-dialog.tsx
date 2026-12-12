import { useState } from "react";

import { useDeleteUsersUserId } from "@/api/generated/users/users";
import type { User } from "@/api/generated/models";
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
  USER_IN_USE: "No se puede eliminar porque ya tomó o entregó pedidos.",
  USER_NOT_FOUND: "Este usuario ya no existe. Recarga la página.",
  SUPER_ADMIN_LOCKED: "El super admin no se puede eliminar.",
  CANNOT_DELETE_SELF: "No puedes eliminar tu propio usuario.",
};

type DeleteUserDialogProps = {
  user?: User;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => Promise<unknown>;
};

export function DeleteUserDialog({ user, onOpenChange, onDeleted }: DeleteUserDialogProps) {
  return (
    <AlertDialog open={user !== undefined} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        {user && (
          <DeleteUserContent
            key={user.id}
            user={user}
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

function DeleteUserContent({ user, onDeleted }: { user: User; onDeleted: () => Promise<void> }) {
  const [error, setError] = useState("");
  const remove = useDeleteUsersUserId<ApiError>(user.id);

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
          "No pudimos eliminar el usuario. Inténtalo de nuevo.",
        ),
      );
    }
  }

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>
          ¿Eliminar a {user.firstName} {user.lastName}?
        </AlertDialogTitle>
        <AlertDialogDescription>
          Perderá el acceso al sistema de inmediato. Solo se pueden eliminar usuarios que no hayan
          tomado ni entregado pedidos.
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
