import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import type { AddPaymentMethod, OrderDetail, OrderPayment } from "@/api/generated/models";
import {
  useDeleteOrdersOrderIdPaymentsPaymentId,
  usePatchOrdersOrderIdStatus,
  usePostOrdersOrderIdPayments,
} from "@/api/generated/orders/orders";
import { useGetUsers } from "@/api/generated/users/users";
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { getApiErrorMessage } from "@/lib/api-error";
import { centsToInput, formatMoney, parseMoneyToCents } from "@/lib/money";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from "./labels";

const orderErrors: Record<string, string> = {
  ORDER_NOT_FOUND: "Este pedido ya no existe. Recarga la página.",
  PAYMENT_NOT_FOUND: "Este pago ya no existe. Recarga la página.",
  OVERPAYMENT: "El pago no puede ser mayor que el saldo pendiente.",
  ORDER_DELIVERED: "El pedido ya se entregó; ya no se puede cambiar de estado.",
  USER_NOT_FOUND: "Ese usuario ya no existe. Elige otro.",
};

type DialogProps = {
  order: OrderDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => Promise<unknown>;
};

/** Registra un pago; propone la mitad del total, o el saldo si queda menos. */
export function RegisterPaymentDialog({ order, open, onOpenChange, onDone }: DialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <RegisterPaymentForm
            order={order}
            onDone={async () => {
              await onDone();
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RegisterPaymentForm({
  order,
  onDone,
}: {
  order: OrderDetail;
  onDone: () => Promise<void>;
}) {
  const [method, setMethod] = useState<AddPaymentMethod>();
  const half = Math.min(Math.round(order.total / 2), order.balance);
  const [amount, setAmount] = useState(centsToInput(half));
  const [error, setError] = useState<{ field?: "method" | "amount"; message: string }>();
  const addPayment = usePostOrdersOrderIdPayments<ApiError>(order.id);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cents = parseMoneyToCents(amount);
    if (cents === null || cents <= 0) {
      setError({ field: "amount", message: "Escribe un monto mayor a cero." });
      return;
    }
    if (cents > order.balance) {
      setError({
        field: "amount",
        message: `El saldo pendiente es de ${formatMoney(order.balance)}.`,
      });
      return;
    }
    if (!method) {
      setError({ field: "method", message: "Elige cómo pagó." });
      return;
    }
    setError(undefined);
    try {
      await addPayment.trigger({ method, amount: cents });
      toast.success(`Pago de ${formatMoney(cents)} registrado`);
      await onDone();
    } catch (cause) {
      setError({
        message: getApiErrorMessage(
          cause,
          orderErrors,
          "No pudimos registrar el pago. Inténtalo de nuevo.",
        ),
      });
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Registrar pago</DialogTitle>
        <DialogDescription>
          Saldo pendiente de {order.customer.name}: {formatMoney(order.balance)}.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field data-invalid={error?.field === "amount" ? true : undefined}>
          <FieldLabel htmlFor="payment-amount">Monto</FieldLabel>
          <InputGroup>
            <InputGroupAddon>$</InputGroupAddon>
            <InputGroupInput
              id="payment-amount"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              aria-invalid={error?.field === "amount" ? true : undefined}
            />
          </InputGroup>
          {error?.field === "amount" && <FieldError>{error.message}</FieldError>}
          {half < order.balance && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setAmount(centsToInput(half))}
              >
                50% del total · {formatMoney(half)}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setAmount(centsToInput(order.balance))}
              >
                Todo el saldo · {formatMoney(order.balance)}
              </Button>
            </div>
          )}
        </Field>
        <Field data-invalid={error?.field === "method" ? true : undefined}>
          <FieldLabel htmlFor="payment-method">Método de pago</FieldLabel>
          <Select
            value={method ?? null}
            onValueChange={(value) => setMethod(PAYMENT_METHODS.find((option) => option === value))}
          >
            <SelectTrigger
              id="payment-method"
              className="w-full"
              aria-invalid={error?.field === "method" ? true : undefined}
            >
              <SelectValue placeholder="Elige">
                {method ? PAYMENT_METHOD_LABELS[method] : undefined}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {PAYMENT_METHODS.map((option) => (
                <SelectItem key={option} value={option}>
                  {PAYMENT_METHOD_LABELS[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {error?.field === "method" && <FieldError>{error.message}</FieldError>}
        </Field>
      </FieldGroup>
      {error && !error.field && (
        <Alert variant="destructive">
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
        <Button type="submit" disabled={addPayment.isMutating}>
          {addPayment.isMutating && <Spinner data-icon="inline-start" />}
          Registrar pago
        </Button>
      </DialogFooter>
    </form>
  );
}

const paidAtFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function DeletePaymentDialog({
  order,
  payment,
  onOpenChange,
  onDone,
}: {
  order: OrderDetail;
  payment?: OrderPayment;
  onOpenChange: (open: boolean) => void;
  onDone: () => Promise<unknown>;
}) {
  return (
    <AlertDialog open={payment !== undefined} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        {payment && (
          <DeletePaymentContent
            key={payment.id}
            order={order}
            payment={payment}
            onDone={async () => {
              await onDone();
              onOpenChange(false);
            }}
          />
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DeletePaymentContent({
  order,
  payment,
  onDone,
}: {
  order: OrderDetail;
  payment: OrderPayment;
  onDone: () => Promise<void>;
}) {
  const [error, setError] = useState("");
  const remove = useDeleteOrdersOrderIdPaymentsPaymentId<ApiError>(order.id, payment.id);

  async function handleDelete() {
    setError("");
    try {
      await remove.trigger();
      toast.success("Pago borrado");
      await onDone();
    } catch (cause) {
      setError(
        getApiErrorMessage(cause, orderErrors, "No pudimos borrar el pago. Inténtalo de nuevo."),
      );
    }
  }

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>¿Borrar el pago de {formatMoney(payment.amount)}?</AlertDialogTitle>
        <AlertDialogDescription>
          {PAYMENT_METHOD_LABELS[payment.method]} del{" "}
          {paidAtFormatter.format(new Date(payment.paidAt))}. Úsalo solo si se registró por error;
          el saldo pendiente vuelve a subir.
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
          Borrar pago
        </Button>
      </AlertDialogFooter>
    </>
  );
}

/** Marca el pedido como entregado: pide quién lo entregó. */
export function DeliverOrderDialog({
  order,
  currentUserId,
  open,
  onOpenChange,
  onDone,
}: DialogProps & { currentUserId: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <DeliverOrderForm
            order={order}
            currentUserId={currentUserId}
            onDone={async () => {
              await onDone();
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function DeliverOrderForm({
  order,
  currentUserId,
  onDone,
}: {
  order: OrderDetail;
  currentUserId: string;
  onDone: () => Promise<void>;
}) {
  const usersQuery = useGetUsers<ApiError>();
  const users = usersQuery.data?.status === 200 ? usersQuery.data.data.data : [];
  const [deliveredBy, setDeliveredBy] = useState(currentUserId);
  const [error, setError] = useState("");
  const changeStatus = usePatchOrdersOrderIdStatus<ApiError>(order.id);
  const selected = users.find((user) => user.id === deliveredBy);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deliveredBy) {
      setError("Elige quién lo entregó.");
      return;
    }
    setError("");
    try {
      await changeStatus.trigger({ status: "delivered", deliveredBy });
      toast.success("Pedido marcado como entregado");
      await onDone();
    } catch (cause) {
      setError(
        getApiErrorMessage(cause, orderErrors, "No pudimos cambiar el estado. Inténtalo de nuevo."),
      );
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Marcar como entregado</DialogTitle>
        <DialogDescription>
          Después de entregarlo ya no se podrá editar ni cambiar de estado; solo registrar pagos.
        </DialogDescription>
      </DialogHeader>
      <Field>
        <FieldLabel htmlFor="delivered-by">Entregó</FieldLabel>
        <Select value={deliveredBy || null} onValueChange={(value) => setDeliveredBy(value ?? "")}>
          <SelectTrigger id="delivered-by" className="w-full">
            <SelectValue placeholder="Elige quién lo entregó">
              {selected ? `${selected.firstName} ${selected.lastName}` : undefined}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {users.map((user) => (
              <SelectItem key={user.id} value={user.id}>
                {user.firstName} {user.lastName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {order.balance > 0 && (
          <FieldDescription>
            Aún tiene un saldo pendiente de {formatMoney(order.balance)}; se puede cobrar después.
          </FieldDescription>
        )}
      </Field>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
        <Button type="submit" disabled={changeStatus.isMutating}>
          {changeStatus.isMutating && <Spinner data-icon="inline-start" />}
          Marcar como entregado
        </Button>
      </DialogFooter>
    </form>
  );
}
