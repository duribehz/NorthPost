import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Check, X } from "lucide-react";

import { useGetAuthMe } from "@/api/generated/authentication/authentication";
import { useGetBranches } from "@/api/generated/branches/branches";
import { useGetItems } from "@/api/generated/items/items";
import type { AddPaymentMethod, CreateOrder } from "@/api/generated/models";
import { usePostOrders } from "@/api/generated/orders/orders";
import { ApiError } from "@/api/http-client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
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
import { parseMoneyToCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from "./labels";
import { emptyDraft } from "./order-draft";
import {
  cardClassName,
  CustomerCard,
  DeliveryCard,
  DiscountField,
  NotesCard,
  useOrderDraft,
} from "./order-form";
import { OrderLinesCard } from "./order-lines-card";
import { deliveryInstant } from "./order-math";
import { OrderSummaryCard } from "./order-summary-card";

const errorMessages: Record<string, string> = {
  VALIDATION_ERROR: "Revisa los datos del pedido.",
  BRANCH_NOT_FOUND: "La sucursal ya no existe. Elige otra.",
  ITEM_NOT_FOUND: "Uno de los platillos ya no está en el menú. Quítalo e inténtalo de nuevo.",
  DISCOUNT_EXCEEDS_SUBTOTAL: "El descuento no puede ser mayor que el subtotal.",
  OVERPAYMENT: "El anticipo no puede ser mayor que el total.",
};

type AdvanceErrors = { advance?: string; method?: string };

export function CreateOrderPage() {
  const navigate = useNavigate();
  const meQuery = useGetAuthMe<ApiError>();
  const branchesQuery = useGetBranches<ApiError>();
  const itemsQuery = useGetItems<ApiError>();
  const createOrder = usePostOrders<ApiError>();
  const me = meQuery.data?.status === 200 ? meQuery.data.data.data : undefined;
  const branches = branchesQuery.data?.status === 200 ? branchesQuery.data.data.data : [];
  const items = itemsQuery.data?.status === 200 ? itemsQuery.data.data.data : [];

  const form = useOrderDraft(emptyDraft());
  const { draft } = form;
  const [method, setMethod] = useState<AddPaymentMethod>();
  const [advanceInput, setAdvanceInput] = useState("");
  const [advanceErrors, setAdvanceErrors] = useState<AdvanceErrors>({});
  const [submitError, setSubmitError] = useState("");
  const advance = advanceInput.trim() ? parseMoneyToCents(advanceInput) : 0;

  function validateAdvance(): AdvanceErrors {
    const found: AdvanceErrors = {};
    if (advance === null) found.advance = "Escribe un monto válido.";
    else if (advance > 0 && form.discount !== null && advance > form.total) {
      found.advance = "El anticipo no puede ser mayor que el total.";
    }
    if (advance !== null && advance > 0 && !method) found.method = "Elige cómo pagó.";
    return found;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    const draftIsValid = form.validate();
    const foundAdvance = validateAdvance();
    setAdvanceErrors(foundAdvance);
    if (!draftIsValid || Object.keys(foundAdvance).length > 0) return;

    const optional = (value: string) => value.trim() || undefined;
    const body: CreateOrder = {
      customer: {
        name: draft.customerName.trim(),
        phone: optional(draft.customerPhone),
        email: optional(draft.customerEmail),
      },
      notes: optional(draft.notes),
      branchId: draft.branchId,
      deliveryDate: deliveryInstant(draft.date!, draft.time)!,
      discount: form.discount!,
      items: draft.lines.map(({ itemId, quantity }) => ({ itemId, quantity })),
      payments: advance && method ? [{ method, amount: advance }] : [],
    };
    try {
      const response = await createOrder.trigger(body);
      const receipt = response.status === 201 ? response.data.meta.receiptEmail : undefined;
      const saved = `Pedido de ${body.customer.name} guardado`;
      if (receipt?.status === "sent") {
        toast.success(saved, { description: `Le enviamos el recibo a ${receipt.to}.` });
      } else {
        toast.success(saved);
      }
      if (receipt?.status === "failed") {
        toast.warning("No pudimos enviar el recibo por correo", {
          description:
            receipt.errorCode === "EMAIL_NOT_CONFIGURED"
              ? "El envío de correos no está configurado. Pide a un administrador que lo active."
              : "Puedes reenviarlo desde el recibo del pedido.",
        });
      }
      void navigate({ to: "/orders" });
    } catch (cause) {
      setSubmitError(
        getApiErrorMessage(
          cause,
          errorMessages,
          "No pudimos guardar el pedido. Inténtalo de nuevo.",
        ),
      );
    }
  }

  const hasErrors = Object.keys(form.errors).length > 0 || Object.keys(advanceErrors).length > 0;

  return (
    <form noValidate onSubmit={handleSubmit} className="flex w-full flex-col gap-6 p-4 sm:p-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1">
          <Breadcrumb>
            <BreadcrumbList className="text-xs">
              <BreadcrumbItem>NorthPost</BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink render={<Link to="/orders" />}>Pedidos</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage className="text-muted-foreground">Nuevo</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="text-2xl font-semibold tracking-[-0.5px]">Nuevo pedido</h1>
          <p className="text-sm text-muted-foreground">
            Captura los datos del cliente, los platillos, la entrega y el anticipo.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/orders"
            className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-9 px-4")}
          >
            <X data-icon="inline-start" />
            Cancelar
          </Link>
          <Button type="submit" size="lg" className="h-9 px-4" disabled={createOrder.isMutating}>
            {createOrder.isMutating ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Check data-icon="inline-start" />
            )}
            Guardar pedido
          </Button>
        </div>
      </header>

      {(hasErrors || submitError) && (
        <Alert variant="destructive">
          <AlertDescription>
            {submitError || "Revisa los campos marcados en rojo."}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <CustomerCard form={form} autoFocus />
          <OrderLinesCard
            items={items}
            lines={draft.lines}
            onChange={(lines) => form.set("lines", lines)}
            error={form.errors.lines}
          />
          <NotesCard form={form} />
        </div>

        <div className="flex flex-col gap-6">
          <DeliveryCard
            form={form}
            branches={branches}
            takenBy={me ? `${me.firstName} ${me.lastName}` : ""}
            takenByHelp="Queda registrado quién tiene la sesión abierta."
          />

          <Card className={cardClassName}>
            <CardHeader>
              <CardTitle className="text-base font-semibold">Pago</CardTitle>
              <CardDescription className="text-xs">
                El anticipo es opcional; los demás pagos se registran después.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4">
                <Field data-invalid={advanceErrors.advance ? true : undefined}>
                  <FieldLabel htmlFor="order-advance">Anticipo</FieldLabel>
                  <InputGroup>
                    <InputGroupAddon>$</InputGroupAddon>
                    <InputGroupInput
                      id="order-advance"
                      value={advanceInput}
                      onChange={(event) => {
                        setAdvanceInput(event.target.value);
                        setAdvanceErrors(({ method }) => ({ method }));
                      }}
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0.00"
                      aria-invalid={advanceErrors.advance ? true : undefined}
                    />
                  </InputGroup>
                  <FieldError>{advanceErrors.advance}</FieldError>
                </Field>
                <Field data-invalid={advanceErrors.method ? true : undefined}>
                  <FieldLabel htmlFor="order-method">Método</FieldLabel>
                  <Select
                    value={method ?? null}
                    onValueChange={(value) => {
                      setMethod(PAYMENT_METHODS.find((option) => option === value));
                      setAdvanceErrors(({ advance }) => ({ advance }));
                    }}
                  >
                    <SelectTrigger
                      id="order-method"
                      className="w-full"
                      aria-invalid={advanceErrors.method ? true : undefined}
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
                  <FieldError>{advanceErrors.method}</FieldError>
                </Field>
              </div>
              <DiscountField form={form} />
            </CardContent>
          </Card>

          <OrderSummaryCard
            subtotal={form.subtotal}
            discount={form.discount}
            discountLabel={form.discountLabel}
            advance={advance}
            method={method}
          />
        </div>
      </div>
    </form>
  );
}
