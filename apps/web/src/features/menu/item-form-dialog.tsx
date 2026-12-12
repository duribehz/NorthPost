import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";

import { usePatchItemsItemId, usePostItems } from "@/api/generated/items/items";
import type { Item } from "@/api/generated/models";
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { getApiErrorMessage } from "@/lib/api-error";
import { centsToInput, parseMoneyToCents } from "@/lib/money";

const errorMessages: Record<string, string> = {
  VALIDATION_ERROR: "Revisa el nombre y el precio del platillo.",
  INVALID_ITEM_NAME: "Escribe un nombre válido para el platillo.",
  INVALID_ITEM_PRICE: "Escribe un precio válido.",
  ITEM_NAME_CONFLICT: "Ya existe un platillo con ese nombre.",
  ITEM_NOT_FOUND: "Este platillo ya no existe. Recarga la página.",
};

type ItemFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Con platillo = editar; sin platillo = crear. */
  item?: Item;
  onSaved: () => Promise<unknown>;
  onDelete: (item: Item) => void;
};

export function ItemFormDialog({
  open,
  onOpenChange,
  item,
  onSaved,
  onDelete,
}: ItemFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <ItemForm
            key={item?.id ?? "new"}
            item={item}
            onSaved={async () => {
              await onSaved();
              onOpenChange(false);
            }}
            onDelete={onDelete}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ItemForm({
  item,
  onSaved,
  onDelete,
}: {
  item?: Item;
  onSaved: () => Promise<void>;
  onDelete: (item: Item) => void;
}) {
  const isEditing = item !== undefined;
  const [name, setName] = useState(item?.name ?? "");
  const [price, setPrice] = useState(item ? centsToInput(item.price) : "");
  const [error, setError] = useState<{ field?: "name" | "price"; message: string }>();
  const create = usePostItems<ApiError>();
  const update = usePatchItemsItemId<ApiError>(item?.id ?? "");
  const isSaving = create.isMutating || update.isMutating;

  const trimmedName = name.trim();
  const priceCents = parseMoneyToCents(price);
  // "1850" y "1,850.00" valen lo mismo: se compara el monto, no el texto.
  const priceChanged =
    priceCents === null ? price.trim() !== "" || isEditing : priceCents !== item?.price;
  const hasChanges = trimmedName !== (item?.name ?? "") || priceChanged;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmedName) {
      setError({ field: "name", message: "Escribe el nombre del platillo." });
      return;
    }
    if (priceCents === null) {
      setError({ field: "price", message: "Escribe un precio válido, por ejemplo 1850.00." });
      return;
    }
    setError(undefined);
    const body = { name: trimmedName, price: priceCents };
    try {
      if (isEditing) await update.trigger(body);
      else await create.trigger(body);
      await onSaved();
    } catch (cause) {
      setError({
        message: getApiErrorMessage(
          cause,
          errorMessages,
          "No pudimos guardar el platillo. Inténtalo de nuevo.",
        ),
      });
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{isEditing ? "Editar platillo" : "Nuevo platillo"}</DialogTitle>
        <DialogDescription>
          {isEditing ? item.name : "Agrega un platillo al menú de la temporada."}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup className="gap-4">
        <Field data-invalid={error?.field === "name" ? true : undefined}>
          <FieldLabel htmlFor="item-name">Nombre</FieldLabel>
          <Input
            id="item-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            autoComplete="off"
            maxLength={200}
            placeholder="Ej. Pavo horneado relleno"
            aria-invalid={error?.field === "name" ? true : undefined}
          />
        </Field>
        <Field data-invalid={error?.field === "price" ? true : undefined}>
          <FieldLabel htmlFor="item-price">Precio</FieldLabel>
          <Input
            id="item-price"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            onBlur={() => {
              if (priceCents !== null) setPrice(centsToInput(priceCents));
            }}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            aria-invalid={error?.field === "price" ? true : undefined}
            aria-describedby="item-price-help"
          />
          <FieldDescription id="item-price-help">Precio por pieza, en pesos.</FieldDescription>
        </Field>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}
      </FieldGroup>

      <DialogFooter>
        {isEditing && (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive sm:mr-auto"
            onClick={() => onDelete(item)}
          >
            <Trash2 data-icon="inline-start" />
            Eliminar
          </Button>
        )}
        <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
        <Button type="submit" disabled={isSaving || !hasChanges}>
          {isSaving && <Spinner data-icon="inline-start" />}
          {isEditing ? "Guardar" : "Crear platillo"}
        </Button>
      </DialogFooter>
    </form>
  );
}
