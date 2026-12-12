import { useState } from "react";
import { es } from "react-day-picker/locale";
import { CalendarIcon } from "lucide-react";

import type { Branch } from "@/api/generated/models";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  draftTotals,
  validateDraft,
  type DraftErrorKey,
  type DraftErrors,
  type OrderDraft,
} from "./order-draft";
import type { DiscountMode } from "./order-math";

export const cardClassName = "gap-4 rounded-lg shadow-xs [--card-spacing:--spacing(6)]";

export const dateFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** Qué error se quita al cambiar cada campo. */
const ERROR_FOR: Partial<Record<keyof OrderDraft, DraftErrorKey>> = {
  customerName: "customerName",
  customerEmail: "customerEmail",
  lines: "lines",
  branchId: "branchId",
  date: "date",
  time: "time",
  discountMode: "discount",
  discountInput: "discount",
};

/** El borrador del pedido, sus errores y sus totales. */
export function useOrderDraft(initial: OrderDraft) {
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<DraftErrors>({});
  const totals = draftTotals(draft);

  function set<K extends keyof OrderDraft>(field: K, value: OrderDraft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
    const errorKey = ERROR_FOR[field];
    if (errorKey && errors[errorKey]) {
      setErrors((current) => {
        const next = { ...current };
        delete next[errorKey];
        return next;
      });
    }
  }

  /** Valida y muestra los errores; regresa si el borrador es válido. */
  function validate() {
    const found = validateDraft(draft);
    setErrors(found);
    return Object.keys(found).length === 0;
  }

  const discountLabel =
    draft.discountMode === "percent" && draft.discountInput.trim()
      ? `Descuento (${draft.discountInput.trim().replace(/%$/, "")}%)`
      : "Descuento";

  return { draft, set, errors, validate, discountLabel, ...totals };
}

export type OrderDraftForm = ReturnType<typeof useOrderDraft>;

const invalid = (form: OrderDraftForm, key: DraftErrorKey) => (form.errors[key] ? true : undefined);

export function CustomerCard({ form, autoFocus }: { form: OrderDraftForm; autoFocus?: boolean }) {
  const { draft, set, errors } = form;
  return (
    <Card className={cardClassName}>
      <CardHeader>
        <CardTitle className="text-base font-semibold">Datos del cliente</CardTitle>
        <CardDescription className="text-xs">Solo el nombre es obligatorio.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={invalid(form, "customerName")}>
          <FieldLabel htmlFor="customer-name">Nombre completo</FieldLabel>
          <Input
            id="customer-name"
            value={draft.customerName}
            onChange={(event) => set("customerName", event.target.value)}
            autoFocus={autoFocus}
            autoComplete="off"
            maxLength={200}
            placeholder="María González"
            aria-invalid={invalid(form, "customerName")}
          />
          <FieldError>{errors.customerName}</FieldError>
        </Field>
        <Field>
          <FieldLabel htmlFor="customer-phone">Teléfono</FieldLabel>
          <Input
            id="customer-phone"
            type="tel"
            value={draft.customerPhone}
            onChange={(event) => set("customerPhone", event.target.value)}
            autoComplete="off"
            maxLength={50}
            placeholder="55 1234 5678"
          />
        </Field>
        <Field data-invalid={invalid(form, "customerEmail")}>
          <FieldLabel htmlFor="customer-email">Correo electrónico</FieldLabel>
          <Input
            id="customer-email"
            type="email"
            value={draft.customerEmail}
            onChange={(event) => set("customerEmail", event.target.value)}
            autoComplete="off"
            maxLength={200}
            placeholder="maria@correo.com"
            aria-invalid={invalid(form, "customerEmail")}
          />
          <FieldError>{errors.customerEmail}</FieldError>
        </Field>
        <Field>
          <FieldLabel htmlFor="customer-address">Dirección de entrega</FieldLabel>
          <Input
            id="customer-address"
            value={draft.customerAddress}
            onChange={(event) => set("customerAddress", event.target.value)}
            autoComplete="off"
            maxLength={500}
            placeholder="Av. Reforma 245, Col. Centro"
          />
        </Field>
      </CardContent>
    </Card>
  );
}

export function NotesCard({ form }: { form: OrderDraftForm }) {
  return (
    <Card className={cardClassName}>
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
            value={form.draft.notes}
            onChange={(event) => form.set("notes", event.target.value)}
            maxLength={2000}
            placeholder="Ej. Sin nuez en la ensalada. Tocar el timbre dos veces."
            className="min-h-20"
          />
        </Field>
      </CardContent>
    </Card>
  );
}

export function DeliveryCard({
  form,
  branches,
  takenBy,
  takenByHelp,
}: {
  form: OrderDraftForm;
  branches: Branch[];
  takenBy: string;
  takenByHelp: string;
}) {
  const { draft, set, errors } = form;
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  return (
    <Card className={cardClassName}>
      <CardHeader>
        <CardTitle className="text-base font-semibold">Entrega</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Field data-invalid={invalid(form, "branchId")}>
          <FieldLabel htmlFor="order-branch">Sucursal</FieldLabel>
          <Select
            value={draft.branchId || null}
            onValueChange={(value) => set("branchId", value ?? "")}
          >
            <SelectTrigger
              id="order-branch"
              className="w-full"
              aria-invalid={invalid(form, "branchId")}
            >
              <SelectValue placeholder="Elige la sucursal">
                {branches.find((branch) => branch.id === draft.branchId)?.name}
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
          <FieldError>{errors.branchId}</FieldError>
        </Field>
        <div className="grid grid-cols-[minmax(0,1fr)_136px] gap-4">
          <Field data-invalid={invalid(form, "date")}>
            <FieldLabel htmlFor="order-date">Fecha de entrega</FieldLabel>
            <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
              <PopoverTrigger
                render={
                  <Button
                    id="order-date"
                    type="button"
                    variant="outline"
                    className="w-full justify-start font-normal data-[empty=true]:text-muted-foreground"
                    data-empty={!draft.date}
                    aria-invalid={invalid(form, "date")}
                  />
                }
              >
                <CalendarIcon data-icon="inline-start" />
                {draft.date ? dateFormatter.format(draft.date) : "Elige el día"}
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  locale={es}
                  selected={draft.date}
                  defaultMonth={draft.date}
                  disabled={{ before: startOfToday() }}
                  onSelect={(day) => {
                    set("date", day);
                    setIsCalendarOpen(false);
                  }}
                />
              </PopoverContent>
            </Popover>
            <FieldError>{errors.date}</FieldError>
          </Field>
          <Field data-invalid={invalid(form, "time")}>
            <FieldLabel htmlFor="order-time">Pasa a recoger</FieldLabel>
            <Input
              id="order-time"
              type="time"
              value={draft.time}
              onChange={(event) => set("time", event.target.value)}
              aria-invalid={invalid(form, "time")}
            />
            <FieldError>{errors.time}</FieldError>
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="order-taken-by">Capturó</FieldLabel>
          <Input id="order-taken-by" value={takenBy} readOnly disabled />
          <FieldDescription>{takenByHelp}</FieldDescription>
        </Field>
      </CardContent>
    </Card>
  );
}

export function DiscountField({ form }: { form: OrderDraftForm }) {
  const { draft, set, errors } = form;
  return (
    <Field data-invalid={invalid(form, "discount")}>
      <FieldLabel htmlFor="order-discount">Descuento</FieldLabel>
      <div className="flex gap-2">
        <ToggleGroup
          variant="outline"
          value={[draft.discountMode]}
          onValueChange={(value: string[]) => {
            const next = value[0] as DiscountMode | undefined;
            if (next) set("discountMode", next);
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
          value={draft.discountInput}
          onChange={(event) => set("discountInput", event.target.value)}
          inputMode="decimal"
          autoComplete="off"
          placeholder={draft.discountMode === "percent" ? "0" : "0.00"}
          aria-invalid={invalid(form, "discount")}
          aria-describedby="order-discount-help"
        />
      </div>
      <FieldDescription id="order-discount-help">
        {draft.discountMode === "percent"
          ? "Porcentaje sobre el subtotal."
          : "Monto en pesos a descontar del subtotal."}
      </FieldDescription>
      <FieldError>{errors.discount}</FieldError>
    </Field>
  );
}

function startOfToday() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}
