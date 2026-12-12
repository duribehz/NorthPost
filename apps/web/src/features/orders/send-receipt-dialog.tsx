import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import type { OrderDetail } from "@/api/generated/models";
import { usePostOrdersOrderIdReceiptEmail } from "@/api/generated/orders/orders";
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
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { getApiErrorMessage } from "@/lib/api-error";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const errorMessages: Record<string, string> = {
  VALIDATION_ERROR: "Revisa el correo electrónico.",
  ORDER_NOT_FOUND: "Este pedido ya no existe.",
  RECEIPT_EMAIL_MISSING: "Escribe a qué correo enviarlo.",
  EMAIL_NOT_CONFIGURED:
    "El envío de correos todavía no está configurado. Pide a un administrador que lo active.",
  EMAIL_SEND_FAILED: "No pudimos enviar el correo. Revisa la dirección e inténtalo de nuevo.",
};

export function SendReceiptDialog({
  order,
  open,
  onOpenChange,
}: {
  order: OrderDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && <SendReceiptForm order={order} onSent={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function SendReceiptForm({ order, onSent }: { order: OrderDetail; onSent: () => void }) {
  const [to, setTo] = useState(order.customer.email ?? "");
  const [error, setError] = useState<{ field?: boolean; message: string }>();
  const sendReceipt = usePostOrdersOrderIdReceiptEmail<ApiError>(order.id);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = to.trim();
    if (!EMAIL_PATTERN.test(address)) {
      setError({ field: true, message: "Escribe un correo válido." });
      return;
    }
    setError(undefined);
    try {
      await sendReceipt.trigger({ to: address });
      toast.success(`Recibo enviado a ${address}`);
      onSent();
    } catch (cause) {
      setError({
        message: getApiErrorMessage(
          cause,
          errorMessages,
          "No pudimos enviar el recibo. Inténtalo de nuevo.",
        ),
      });
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Enviar recibo por correo</DialogTitle>
        <DialogDescription>
          Le llega a {order.customer.name} el recibo con lo que tiene el pedido ahora.
        </DialogDescription>
      </DialogHeader>
      <Field data-invalid={error?.field ? true : undefined}>
        <FieldLabel htmlFor="receipt-email">Correo electrónico</FieldLabel>
        <Input
          id="receipt-email"
          type="email"
          value={to}
          onChange={(event) => setTo(event.target.value)}
          autoComplete="off"
          autoFocus
          maxLength={200}
          placeholder="maria@correo.com"
          aria-invalid={error?.field ? true : undefined}
        />
        {error?.field ? (
          <FieldError>{error.message}</FieldError>
        ) : (
          !order.customer.email && (
            <FieldDescription>El pedido no tiene correo guardado.</FieldDescription>
          )
        )}
      </Field>
      {error && !error.field && (
        <Alert variant="destructive">
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
        <Button type="submit" disabled={sendReceipt.isMutating}>
          {sendReceipt.isMutating && <Spinner data-icon="inline-start" />}
          Enviar recibo
        </Button>
      </DialogFooter>
    </form>
  );
}
