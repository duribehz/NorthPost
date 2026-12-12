import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { es } from "react-day-picker/locale";
import { toast } from "sonner";
import { CalendarIcon, Check, X } from "lucide-react";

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
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { getApiErrorMessage } from "@/lib/api-error";
import { parseMoneyToCents } from "@/lib/money";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from "./labels";
import { OrderLinesCard } from "./order-lines-card";
import {
  deliveryInstant,
  discountCents,
  subtotalOf,
  type DiscountMode,
  type DraftLine,
} from "./order-math";
import { OrderSummaryCard } from "./order-summary-card";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const dateFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const errorMessages: Record<string, string> = {
  VALIDATION_ERROR: "Revisa los datos del pedido.",
  BRANCH_NOT_FOUND: "La sucursal ya no existe. Elige otra.",
  ITEM_NOT_FOUND: "Uno de los platillos ya no está en el menú. Quítalo e inténtalo de nuevo.",
  DISCOUNT_EXCEEDS_SUBTOTAL: "El descuento no puede ser mayor que el subtotal.",
  OVERPAYMENT: "El anticipo no puede ser mayor que el total.",
};

type FieldName =
  | "customerName"
  | "customerEmail"
  | "lines"
  | "branch"
  | "date"
  | "time"
  | "discount"
  | "advance"
  | "method";
type Errors = Partial<Record<FieldName, string>>;

export function CreateOrderPage() {
  const navigate = useNavigate();
  const meQuery = useGetAuthMe<ApiError>();
  const branchesQuery = useGetBranches<ApiError>();
  const itemsQuery = useGetItems<ApiError>();
  const createOrder = usePostOrders<ApiError>();
  const me = meQuery.data?.status === 200 ? meQuery.data.data.data : undefined;
  const branches = branchesQuery.data?.status === 200 ? branchesQuery.data.data.data : [];
  const items = itemsQuery.data?.status === 200 ? itemsQuery.data.data.data : [];

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [notes, setNotes] = useState("");
  const [branchId, setBranchId] = useState("");
  const [date, setDate] = useState<Date>();
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [time, setTime] = useState("");
  const [method, setMethod] = useState<AddPaymentMethod>();
  const [advanceInput, setAdvanceInput] = useState("");
  const [discountMode, setDiscountMode] = useState<DiscountMode>("percent");
  const [discountInput, setDiscountInput] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState("");

  const subtotal = subtotalOf(lines);
  const discount = discountCents(subtotal, discountMode, discountInput);
  const total = subtotal - (discount ?? 0);
  const advance = advanceInput.trim() ? parseMoneyToCents(advanceInput) : 0;
  const discountLabel =
    discountMode === "percent" && discountInput.trim()
      ? `Descuento (${discountInput.trim().replace(/%$/, "")}%)`
      : "Descuento";

  /** Cambia un valor y quita el error que tenía su campo. */
  function edit<T>(field: FieldName | undefined, setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      if (field && errors[field]) {
        setErrors((current) => {
          const next = { ...current };
          delete next[field];
          return next;
        });
      }
    };
  }

  function validate(): Errors {
    const found: Errors = {};
    if (!customerName.trim()) found.customerName = "Escribe el nombre del cliente.";
    if (customerEmail.trim() && !EMAIL.test(customerEmail.trim())) {
      found.customerEmail = "Escribe un correo válido.";
    }
    if (lines.length === 0) found.lines = "Agrega al menos un platillo.";
    if (!branchId) found.branch = "Elige la sucursal.";
    if (!date) found.date = "Elige la fecha.";
    if (!time) found.time = "Escribe la hora.";
    if (discount === null) {
      found.discount =
        discountMode === "percent"
          ? "Escribe un porcentaje de 0 a 100."
          : "Escribe un monto válido.";
    } else if (discount > subtotal) {
      found.discount = "El descuento no puede ser mayor que el subtotal.";
    }
    if (advance === null) found.advance = "Escribe un monto válido.";
    else if (advance > 0 && discount !== null && advance > total) {
      found.advance = "El anticipo no puede ser mayor que el total.";
    }
    if (advance !== null && advance > 0 && !method) found.method = "Elige cómo pagó.";
    return found;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const optional = (value: string) => value.trim() || undefined;
    const body: CreateOrder = {
      customer: {
        name: customerName.trim(),
        phone: optional(customerPhone),
        email: optional(customerEmail),
        address: optional(customerAddress),
      },
      notes: optional(notes),
      branchId,
      deliveryDate: deliveryInstant(date!, time)!,
      discount: discount!,
      items: lines.map(({ itemId, quantity }) => ({ itemId, quantity })),
      payments: advance && method ? [{ method, amount: advance }] : [],
    };
    try {
      await createOrder.trigger(body);
      toast.success(`Pedido de ${body.customer.name} guardado`);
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

  const invalid = (field: FieldName) => (errors[field] ? true : undefined);
  const hasErrors = Object.keys(errors).length > 0;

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
          <Card className="gap-4 rounded-lg shadow-xs [--card-spacing:--spacing(6)]">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Datos del cliente</CardTitle>
              <CardDescription className="text-xs">Solo el nombre es obligatorio.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={invalid("customerName")}>
                <FieldLabel htmlFor="customer-name">Nombre completo</FieldLabel>
                <Input
                  id="customer-name"
                  value={customerName}
                  onChange={(event) => edit("customerName", setCustomerName)(event.target.value)}
                  autoFocus
                  autoComplete="off"
                  maxLength={200}
                  placeholder="María González"
                  aria-invalid={invalid("customerName")}
                />
                <FieldError>{errors.customerName}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="customer-phone">Teléfono</FieldLabel>
                <Input
                  id="customer-phone"
                  type="tel"
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  autoComplete="off"
                  maxLength={50}
                  placeholder="55 1234 5678"
                />
              </Field>
              <Field data-invalid={invalid("customerEmail")}>
                <FieldLabel htmlFor="customer-email">Correo electrónico</FieldLabel>
                <Input
                  id="customer-email"
                  type="email"
                  value={customerEmail}
                  onChange={(event) => edit("customerEmail", setCustomerEmail)(event.target.value)}
                  autoComplete="off"
                  maxLength={200}
                  placeholder="maria@correo.com"
                  aria-invalid={invalid("customerEmail")}
                />
                <FieldError>{errors.customerEmail}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="customer-address">Dirección de entrega</FieldLabel>
                <Input
                  id="customer-address"
                  value={customerAddress}
                  onChange={(event) => setCustomerAddress(event.target.value)}
                  autoComplete="off"
                  maxLength={500}
                  placeholder="Av. Reforma 245, Col. Centro"
                />
              </Field>
            </CardContent>
          </Card>

          <OrderLinesCard
            items={items}
            lines={lines}
            onChange={edit("lines", setLines)}
            error={errors.lines}
          />

          <Card className="gap-4 rounded-lg shadow-xs [--card-spacing:--spacing(6)]">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Notas</CardTitle>
            </CardHeader>
            <CardContent>
              <Field>
                <FieldLabel htmlFor="order-notes" className="sr-only">
                  Notas del pedido
                </FieldLabel>
                <Textarea
                  id="order-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={2000}
                  placeholder="Ej. Sin nuez en la ensalada. Tocar el timbre dos veces."
                  className="min-h-20"
                />
              </Field>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card className="gap-4 rounded-lg shadow-xs [--card-spacing:--spacing(6)]">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Entrega</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Field data-invalid={invalid("branch")}>
                <FieldLabel htmlFor="order-branch">Sucursal</FieldLabel>
                <Select
                  value={branchId || null}
                  onValueChange={(value) => edit("branch", setBranchId)(value ?? "")}
                >
                  <SelectTrigger
                    id="order-branch"
                    className="w-full"
                    aria-invalid={invalid("branch")}
                  >
                    <SelectValue placeholder="Elige la sucursal">
                      {branches.find((branch) => branch.id === branchId)?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((branch) => (
                      <SelectItem key={branch.id} value={branch.id}>
                        {branch.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>{errors.branch}</FieldError>
              </Field>
              <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-4">
                <Field data-invalid={invalid("date")}>
                  <FieldLabel htmlFor="order-date">Fecha de entrega</FieldLabel>
                  <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                    <PopoverTrigger
                      render={
                        <Button
                          id="order-date"
                          type="button"
                          variant="outline"
                          className="w-full justify-start font-normal data-[empty=true]:text-muted-foreground"
                          data-empty={!date}
                          aria-invalid={invalid("date")}
                        />
                      }
                    >
                      <CalendarIcon data-icon="inline-start" />
                      {date ? dateFormatter.format(date) : "Elige el día"}
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        locale={es}
                        selected={date}
                        defaultMonth={date}
                        disabled={{ before: startOfToday() }}
                        onSelect={(day) => {
                          edit("date", setDate)(day);
                          setIsCalendarOpen(false);
                        }}
                      />
                    </PopoverContent>
                  </Popover>
                  <FieldError>{errors.date}</FieldError>
                </Field>
                <Field data-invalid={invalid("time")}>
                  <FieldLabel htmlFor="order-time">Hora</FieldLabel>
                  <Input
                    id="order-time"
                    type="time"
                    value={time}
                    onChange={(event) => edit("time", setTime)(event.target.value)}
                    aria-invalid={invalid("time")}
                  />
                  <FieldError>{errors.time}</FieldError>
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="order-taken-by">Capturó</FieldLabel>
                <Input
                  id="order-taken-by"
                  value={me ? `${me.firstName} ${me.lastName}` : ""}
                  readOnly
                  disabled
                />
                <FieldDescription>Queda registrado quién tiene la sesión abierta.</FieldDescription>
              </Field>
            </CardContent>
          </Card>

          <Card className="gap-4 rounded-lg shadow-xs [--card-spacing:--spacing(6)]">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Pago</CardTitle>
              <CardDescription className="text-xs">
                El anticipo es opcional; los demás pagos se registran después.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4">
                <Field data-invalid={invalid("advance")}>
                  <FieldLabel htmlFor="order-advance">Anticipo</FieldLabel>
                  <InputGroup>
                    <InputGroupAddon>$</InputGroupAddon>
                    <InputGroupInput
                      id="order-advance"
                      value={advanceInput}
                      onChange={(event) => edit("advance", setAdvanceInput)(event.target.value)}
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0.00"
                      aria-invalid={invalid("advance")}
                    />
                  </InputGroup>
                  <FieldError>{errors.advance}</FieldError>
                </Field>
                <Field data-invalid={invalid("method")}>
                  <FieldLabel htmlFor="order-method">Método</FieldLabel>
                  <Select
                    value={method ?? null}
                    onValueChange={(value) =>
                      edit("method", setMethod)((value as AddPaymentMethod | null) ?? undefined)
                    }
                  >
                    <SelectTrigger
                      id="order-method"
                      className="w-full"
                      aria-invalid={invalid("method")}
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
                  <FieldError>{errors.method}</FieldError>
                </Field>
              </div>
              <Field data-invalid={invalid("discount")}>
                <FieldLabel htmlFor="order-discount">Descuento</FieldLabel>
                <div className="flex gap-2">
                  <ToggleGroup
                    variant="outline"
                    value={[discountMode]}
                    onValueChange={(value: string[]) => {
                      const next = value[0] as DiscountMode | undefined;
                      if (next) edit("discount", setDiscountMode)(next);
                    }}
                    aria-label="Tipo de descuento"
                  >
                    <ToggleGroupItem value="percent" aria-label="Porcentaje">
                      %
                    </ToggleGroupItem>
                    <ToggleGroupItem value="amount" aria-label="Monto en pesos">
                      $
                    </ToggleGroupItem>
                  </ToggleGroup>
                  <Input
                    id="order-discount"
                    value={discountInput}
                    onChange={(event) => edit("discount", setDiscountInput)(event.target.value)}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={discountMode === "percent" ? "0" : "0.00"}
                    aria-invalid={invalid("discount")}
                    aria-describedby="order-discount-help"
                  />
                </div>
                <FieldDescription id="order-discount-help">
                  {discountMode === "percent"
                    ? "Porcentaje sobre el subtotal."
                    : "Monto en pesos a descontar del subtotal."}
                </FieldDescription>
                <FieldError>{errors.discount}</FieldError>
              </Field>
            </CardContent>
          </Card>

          <OrderSummaryCard
            subtotal={subtotal}
            discount={discount}
            discountLabel={discountLabel}
            advance={advance}
            method={method}
          />
        </div>
      </div>
    </form>
  );
}

function startOfToday() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}
