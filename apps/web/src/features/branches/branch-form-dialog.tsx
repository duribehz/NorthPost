import { useState, type FormEvent } from "react";

import { usePatchBranchesBranchId, usePostBranches } from "@/api/generated/branches/branches";
import type { Branch } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { getApiErrorMessage } from "@/lib/api-error";

const errorMessages: Record<string, string> = {
  VALIDATION_ERROR: "Escribe un nombre válido para la sucursal.",
  BRANCH_NAME_CONFLICT: "Ya existe una sucursal con ese nombre.",
  BRANCH_NOT_FOUND: "Esta sucursal ya no existe. Recarga la página.",
};

type BranchFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branch?: Branch;
  onSaved: () => Promise<unknown>;
};

export function BranchFormDialog({ open, onOpenChange, branch, onSaved }: BranchFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <BranchForm
            key={branch?.id ?? "new"}
            branch={branch}
            onSaved={async () => {
              await onSaved();
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function BranchForm({ branch, onSaved }: { branch?: Branch; onSaved: () => Promise<void> }) {
  const isEditing = branch !== undefined;
  const [name, setName] = useState(branch?.name ?? "");
  const [error, setError] = useState("");
  const create = usePostBranches<ApiError>();
  const update = usePatchBranchesBranchId<ApiError>(branch?.id ?? "");
  const isSaving = create.isMutating || update.isMutating;
  const trimmedName = name.trim();
  const isUnchanged = isEditing && trimmedName === branch.name;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmedName) {
      setError("Escribe el nombre de la sucursal.");
      return;
    }
    setError("");
    try {
      if (isEditing) await update.trigger({ name: trimmedName });
      else await create.trigger({ name: trimmedName });
      await onSaved();
    } catch (cause) {
      setError(
        getApiErrorMessage(
          cause,
          errorMessages,
          "No pudimos guardar la sucursal. Inténtalo de nuevo.",
        ),
      );
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{isEditing ? "Editar sucursal" : "Nueva sucursal"}</DialogTitle>
        <DialogDescription>
          {isEditing
            ? "Cambia el nombre con el que aparece en los pedidos."
            : "Registra una sucursal para poder asignarle pedidos."}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup className="gap-4">
        <Field data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor="branch-name">Nombre</FieldLabel>
          <Input
            id="branch-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            autoComplete="off"
            maxLength={100}
            placeholder="Ej. Sucursal Centro"
            aria-invalid={error ? true : undefined}
          />
        </Field>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </FieldGroup>

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
        <Button type="submit" disabled={isSaving || isUnchanged}>
          {isSaving && <Spinner data-icon="inline-start" />}
          {isEditing ? "Guardar cambios" : "Crear sucursal"}
        </Button>
      </DialogFooter>
    </form>
  );
}
