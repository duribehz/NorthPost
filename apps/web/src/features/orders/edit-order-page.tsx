import { useEffect, useState, type FormEvent } from "react";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Banknote,
  Check,
  CircleCheck,
  ClipboardX,
  ReceiptText,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";

import { useGetAuthMe } from "@/api/generated/authentication/authentication";
import { useGetBranches } from "@/api/generated/branches/branches";
import { useGetItems } from "@/api/generated/items/items";
import type { OrderDetail, OrderPayment, OrderSummaryStatus } from "@/api/generated/models";
import {
  useGetOrdersOrderId,
  usePatchOrdersOrderId,
  usePatchOrdersOrderIdStatus,
} from "@/api/generated/orders/orders";
import { ApiError } from "@/api/http-client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { getApiErrorCode, getApiErrorMessage } from "@/lib/api-error";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { DeleteOrderDialog } from "./delete-order-dialog";
import { ORDER_STATUS_LABELS, ORDER_STATUSES, PAYMENT_METHOD_LABELS } from "./labels";
import { DeletePaymentDialog, DeliverOrderDialog, RegisterPaymentDialog } from "./order-dialogs";
import { draftChanges, draftFromOrder } from "./order-draft";
import {
  cardClassName,
  CustomerCard,
  dateFormatter,
  DeliveryCard,
  DiscountField,
  NotesCard,
  useOrderDraft,
} from "./order-form";
import { OrderLinesCard } from "./order-lines-card";
import { OrderStatusBadge, PaymentStatusBadge } from "./status-badge";

const route = getRouteApi("/orders/$orderId");
const timeFormatter = new Intl.DateTimeFormat("es-MX", { timeStyle: "short", hour12: false });

const saveErrors: Record<string, string> = {
  VALIDATION_ERROR: "Revisa los datos del pedido.",
  ORDER_NOT_FOUND: "Este pedido ya no existe.",
  ORDER_DELIVERED: "El pedido ya se entregó; ya no se puede editar.",
  BRANCH_NOT_FOUND: "La sucursal ya no existe. Elige otra.",
  ITEM_NOT_FOUND: "Uno de los platillos ya no está en el menú. Quítalo e inténtalo de nuevo.",
  DUPLICATE_ORDER_ITEM: "Un platillo aparece dos veces. Deja solo uno con la cantidad total.",
  DISCOUNT_EXCEEDS_SUBTOTAL: "El descuento no puede ser mayor que el subtotal.",
  TOTAL_BELOW_PAID:
    "El total no puede quedar por debajo de lo que ya se pagó. Borra algún pago o ajusta el pedido.",
};

const statusErrors: Record<string, string> = {
  ORDER_NOT_FOUND: "Este pedido ya no existe.",
  ORDER_DELIVERED: "El pedido ya se entregó; ya no se puede cambiar de estado.",
};

export function EditOrderPage() {
  const { orderId } = route.useParams();
  // El formulario copia el pedido una sola vez al abrirse, así que no debe partir de
  // la copia guardada en este dispositivo: puede ser vieja si otro lo editó. Se pide
  // el pedido al servidor cada vez que se abre y se espera esa respuesta.
  const orderQuery = useGetOrdersOrderId<ApiError>(orderId, {
    swr: { revalidateOnMount: false },
  });
  const [fresh, setFresh] = useState(false);
  const { mutate } = orderQuery;
  useEffect(() => {
    setFresh(false);
    void mutate().finally(() => setFresh(true));
  }, [orderId, mutate]);
  const order = fresh && orderQuery.data?.status === 200 ? orderQuery.data.data.data : undefined;

  if (order) {
    return <EditOrderForm key={order.id} order={order} refresh={() => orderQuery.mutate()} />;
  }

  const code = fresh ? getApiErrorCode(orderQuery.error) : undefined;
  return (
    <div className="flex w-full flex-col gap-6 p-4 sm:p-8">
      {code === "ORDER_NOT_FOUND" || code === "VALIDATION_ERROR" ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ClipboardX />
            </EmptyMedia>
            <EmptyTitle>Este pedido no existe</EmptyTitle>
            <EmptyDescription>Puede que lo hayan eliminado.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link to="/orders" className={buttonVariants({ variant: "outline" })}>
              Ver pedidos
            </Link>
          </EmptyContent>
        </Empty>
      ) : fresh && orderQuery.error ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <RefreshCw />
            </EmptyMedia>
            <EmptyTitle>No pudimos cargar el pedido</EmptyTitle>
            <EmptyDescription>Revisa tu conexión e inténtalo de nuevo.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void orderQuery.mutate()}>
              Intentar de nuevo
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-8 w-72" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <Skeleton className="h-96 rounded-lg" />
            <Skeleton className="h-96 rounded-lg" />
          </div>
        </>
      )}
    </div>
  );
}

function EditOrderForm({
  order,
  refresh,
}: {
  order: OrderDetail;
  refresh: () => Promise<unknown>;
}) {
  const navigate = useNavigate();
  const meQuery = useGetAuthMe<ApiError>();
  const me = meQuery.data?.status === 200 ? meQuery.data.data.data : undefined;
  const isAdmin = me !== undefined && me.role !== "seller";
  const branchesQuery = useGetBranches<ApiError>();
  const itemsQuery = useGetItems<ApiError>();
  const branches = branchesQuery.data?.status === 200 ? branchesQuery.data.data.data : [];
  const items = itemsQuery.data?.status === 200 ? itemsQuery.data.data.data : [];

  // Lo que tenía el pedido al abrirlo: contra eso se detectan los cambios.
  const [initial] = useState(() => draftFromOrder(order));
  const form = useOrderDraft(initial);
  const changes = draftChanges(initial, form.draft);
  const hasChanges = Object.keys(changes).length > 0;
  const isDelivered = order.status === "delivered";

  const save = usePatchOrdersOrderId<ApiError>(order.id);
  const changeStatus = usePatchOrdersOrderIdStatus<ApiError>(order.id);
  const [submitError, setSubmitError] = useState("");
  const [dialog, setDialog] = useState<"payment" | "deliver" | "delete">();
  const [paymentToDelete, setPaymentToDelete] = useState<OrderPayment>();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    if (!form.validate() || !hasChanges) return;
    try {
      await save.trigger(changes);
      toast.success("Cambios guardados");
      void navigate({ to: "/orders" });
    } catch (cause) {
      setSubmitError(
        getApiErrorMessage(
          cause,
          saveErrors,
          "No pudimos guardar los cambios. Inténtalo de nuevo.",
        ),
      );
    }
  }

  async function handleStatus(status: OrderSummaryStatus) {
    if (status === order.status) return;
    if (status === "delivered") {
      setDialog("deliver");
      return;
    }
    try {
      await changeStatus.trigger({ status });
      toast.success(`Pedido marcado como ${ORDER_STATUS_LABELS[status].toLowerCase()}`);
      await refresh();
    } catch (cause) {
      toast.error(
        getApiErrorMessage(
          cause,
          statusErrors,
          "No pudimos cambiar el estado. Inténtalo de nuevo.",
        ),
      );
    }
  }

  const delivery = new Date(order.deliveryDate);
  const paid = order.paid;
  const balance = Math.max(form.total - paid, 0);
  const hasErrors = Object.keys(form.errors).length > 0;

  return (
    <form noValidate onSubmit={handleSubmit} className="flex w-full flex-col gap-6 p-4 sm:p-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Breadcrumb>
            <BreadcrumbList className="text-xs">
              <BreadcrumbItem>NorthPost</BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink render={<Link to="/orders" />}>Pedidos</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem className="min-w-0">
                <BreadcrumbPage className="truncate text-muted-foreground">
                  {order.customer.name}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="truncate text-2xl font-semibold tracking-[-0.5px]">
            Pedido de {order.customer.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            Entrega el {dateFormatter.format(delivery)} · pasa a recoger a las{" "}
            {timeFormatter.format(delivery)} · {order.branch.name}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/orders"
            className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-9 px-4")}
          >
            <X data-icon="inline-start" />
            {isDelivered ? "Volver" : "Cancelar"}
          </Link>
          {!isDelivered && (
            <Button
              type="submit"
              size="lg"
              className="h-9 px-4"
              disabled={!hasChanges || save.isMutating}
            >
              {save.isMutating ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Check data-icon="inline-start" />
              )}
              Guardar cambios
            </Button>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <OrderStatusBadge status={order.status} />
        <PaymentStatusBadge status={order.paymentStatus} />
        <div className="flex-1" />
        <Select
          value={order.status}
          onValueChange={(value) => {
            const status = ORDER_STATUSES.find((option) => option === value);
            if (status) void handleStatus(status);
          }}
          disabled={isDelivered || changeStatus.isMutating}
        >
          <SelectTrigger className="w-full bg-background sm:w-64" aria-label="Cambiar estado">
            <SelectValue>Cambiar estado: {ORDER_STATUS_LABELS[order.status]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {ORDER_STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {ORDER_STATUS_LABELS[status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* Con cambios sin guardar el recibo saldría con datos viejos, y al irse se perderían. */}
        {hasChanges ? (
          <Button type="button" variant="outline" className="h-9" disabled>
            <ReceiptText data-icon="inline-start" />
            Guarda para ver el recibo
          </Button>
        ) : (
          <Link
            to="/orders/$orderId/receipt"
            params={{ orderId: order.id }}
            className={cn(buttonVariants({ variant: "outline" }), "h-9")}
          >
            <ReceiptText data-icon="inline-start" />
            Recibo
          </Link>
        )}
        {isAdmin && !isDelivered && (
          <Button
            type="button"
            variant="destructive"
            className="h-9"
            onClick={() => setDialog("delete")}
          >
            <Trash2 data-icon="inline-start" />
            Eliminar
          </Button>
        )}
      </div>

      {isDelivered && (
        <Alert>
          <CircleCheck />
          <AlertTitle>
            Entregado
            {order.deliveredBy &&
              ` por ${order.deliveredBy.firstName} ${order.deliveredBy.lastName}`}
          </AlertTitle>
          <AlertDescription>
            Un pedido entregado ya no se puede editar ni cambiar de estado; solo registrar pagos.
          </AlertDescription>
        </Alert>
      )}

      {(hasErrors || submitError) && (
        <Alert variant="destructive">
          <AlertDescription>
            {submitError || "Revisa los campos marcados en rojo."}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <fieldset disabled={isDelivered} className="flex min-w-0 flex-col gap-6">
          <CustomerCard form={form} />
          <OrderLinesCard
            items={items}
            lines={form.draft.lines}
            onChange={(lines) => form.set("lines", lines)}
            error={form.errors.lines}
          />
          <NotesCard form={form} />
        </fieldset>

        <div className="flex min-w-0 flex-col gap-6">
          <fieldset disabled={isDelivered} className="flex min-w-0 flex-col gap-6">
            <DeliveryCard
              form={form}
              branches={branches}
              takenBy={`${order.takenBy.firstName} ${order.takenBy.lastName}`}
              takenByHelp={`Capturado el ${dateFormatter.format(new Date(order.createdAt))}.`}
            />
            <Card className={cardClassName}>
              <CardHeader>
                <CardTitle className="text-base font-semibold">Descuento</CardTitle>
              </CardHeader>
              <CardContent>
                <DiscountField form={form} />
              </CardContent>
            </Card>
          </fieldset>

          <Card className={cardClassName}>
            <CardHeader className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">Resumen del pedido</CardTitle>
              <PaymentStatusBadge status={order.paymentStatus} />
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <SummaryRow label="Subtotal" value={formatMoney(form.subtotal)} />
              {form.discount !== null && form.discount > 0 && (
                <SummaryRow
                  label={form.discountLabel}
                  value={`−${formatMoney(form.discount)}`}
                  valueClassName="text-green-700 dark:text-green-500"
                />
              )}
              <Separator />
              <div className="flex items-center justify-between text-base font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(form.total)}</span>
              </div>
              {hasChanges && form.total !== order.total && (
                <p className="text-xs text-muted-foreground">
                  Antes {formatMoney(order.total)}; cambia al guardar.
                </p>
              )}
              <Separator />
              {order.payments.length === 0 ? (
                <p className="text-muted-foreground">Sin pagos registrados.</p>
              ) : (
                <ul className="flex flex-col gap-1" aria-label="Pagos">
                  {order.payments.map((payment) => (
                    <li key={payment.id} className="flex items-center gap-2 text-muted-foreground">
                      <span className="min-w-0 flex-1 truncate">
                        {PAYMENT_METHOD_LABELS[payment.method]} ·{" "}
                        {dateFormatter.format(new Date(payment.paidAt))}
                      </span>
                      <span className="tabular-nums">{formatMoney(payment.amount)}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Borrar pago de ${formatMoney(payment.amount)}`}
                        onClick={() => setPaymentToDelete(payment)}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <SummaryRow label="Saldo pendiente" value={formatMoney(balance)} />
              <Button
                type="button"
                className="mt-1 w-full"
                disabled={order.balance <= 0}
                onClick={() => setDialog("payment")}
              >
                <Banknote data-icon="inline-start" />
                {order.balance > 0 ? "Registrar pago" : "Pagado por completo"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <RegisterPaymentDialog
        order={order}
        open={dialog === "payment"}
        onOpenChange={(open) => setDialog(open ? "payment" : undefined)}
        onDone={refresh}
      />
      <DeliverOrderDialog
        order={order}
        currentUserId={me?.id ?? ""}
        open={dialog === "deliver"}
        onOpenChange={(open) => setDialog(open ? "deliver" : undefined)}
        onDone={refresh}
      />
      <DeletePaymentDialog
        order={order}
        payment={paymentToDelete}
        onOpenChange={(open) => {
          if (!open) setPaymentToDelete(undefined);
        }}
        onDone={refresh}
      />
      <DeleteOrderDialog
        order={dialog === "delete" ? order : undefined}
        onOpenChange={(open) => {
          if (!open) setDialog(undefined);
        }}
        onDeleted={async () => {
          toast.success(`Pedido de ${order.customer.name} eliminado`);
          await navigate({ to: "/orders" });
        }}
      />
    </form>
  );
}

function SummaryRow({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className={valueClassName ?? "tabular-nums"}>{value}</span>
    </div>
  );
}
