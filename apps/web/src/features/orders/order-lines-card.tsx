import { useState } from "react";
import { Minus, Plus, Trash2, Utensils } from "lucide-react";

import type { Item } from "@/api/generated/models";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { FieldError } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { formatMoney } from "@/lib/money";
import {
  formatQuantity,
  lineTotal,
  MAX_QUANTITY,
  ONE_KILO,
  parseQuantity,
  QUANTITY_STEP,
  type DraftLine,
} from "./order-math";

type OrderLinesCardProps = {
  items: Item[];
  lines: DraftLine[];
  onChange: (lines: DraftLine[]) => void;
  error?: string;
};

export function OrderLinesCard({ items, lines, onChange, error }: OrderLinesCardProps) {
  const [search, setSearch] = useState("");

  function add(item: Item) {
    const existing = lines.find((line) => line.itemId === item.id);
    onChange(
      existing
        ? lines.map((line) =>
            line.itemId === item.id
              ? { ...line, quantity: Math.min(line.quantity + ONE_KILO, MAX_QUANTITY) }
              : line,
          )
        : [
            ...lines,
            { itemId: item.id, name: item.name, unitPrice: item.price, quantity: ONE_KILO },
          ],
    );
    setSearch("");
  }

  function setQuantity(itemId: string, quantity: number) {
    onChange(lines.map((line) => (line.itemId === itemId ? { ...line, quantity } : line)));
  }

  return (
    <Card className="gap-4 rounded-lg shadow-xs [--card-spacing:--spacing(6)]">
      <CardHeader>
        <CardTitle className="text-base font-semibold">Platillos</CardTitle>
        <CardDescription className="text-xs">
          Busca platillos del menú y ajusta la cantidad.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Combobox
          items={items}
          value={null}
          onValueChange={(item: Item | null) => {
            if (item) add(item);
          }}
          inputValue={search}
          onInputValueChange={setSearch}
          itemToStringLabel={(item: Item) => item.name}
        >
          <ComboboxInput
            placeholder="Buscar platillo para agregar…"
            className="w-full"
            aria-label="Agregar platillo"
            aria-invalid={error ? true : undefined}
          />
          <ComboboxContent>
            <ComboboxEmpty>No hay platillos con ese nombre.</ComboboxEmpty>
            <ComboboxList>
              {(item: Item) => (
                <ComboboxItem key={item.id} value={item}>
                  <span className="flex-1 truncate">{item.name}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {formatMoney(item.price)}
                  </span>
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
        {error && <FieldError>{error}</FieldError>}

        {lines.length === 0 ? (
          <Empty className="border border-dashed py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Utensils />
              </EmptyMedia>
              <EmptyTitle>Sin platillos</EmptyTitle>
              <EmptyDescription>Agrega al menos un platillo al pedido.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="flex flex-col">
            {lines.map((line) => (
              <QuantityLine
                key={line.itemId}
                line={line}
                onQuantity={(quantity) => setQuantity(line.itemId, quantity)}
                onRemove={() => onChange(lines.filter((other) => other.itemId !== line.itemId))}
              />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function QuantityLine({
  line,
  onQuantity,
  onRemove,
}: {
  line: DraftLine;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}) {
  // Lo que se escribe a mano puede quedar vacío un momento; al salir se corrige.
  const [typed, setTyped] = useState<string>();

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3 last:border-b-0 sm:px-2">
      {/* El nombre completo en su propio renglón: se lee de un vistazo qué se pidió. */}
      <span className="min-w-0 basis-full text-sm font-medium">{line.name}</span>
      <InputGroup className="w-[148px] shrink-0">
        <InputGroupAddon align="inline-start">
          <InputGroupButton
            size="icon-xs"
            aria-label={`Quitar medio kilo de ${line.name}`}
            disabled={line.quantity <= QUANTITY_STEP}
            onClick={() => onQuantity(line.quantity - QUANTITY_STEP)}
          >
            <Minus />
          </InputGroupButton>
        </InputGroupAddon>
        <InputGroupInput
          value={typed ?? formatQuantity(line.quantity)}
          onChange={(event) => {
            setTyped(event.target.value);
            const quantity = parseQuantity(event.target.value);
            if (quantity !== null) onQuantity(quantity);
          }}
          onBlur={() => setTyped(undefined)}
          inputMode="decimal"
          aria-label={`Kilos de ${line.name}`}
          className="px-0 text-right tabular-nums"
        />
        <InputGroupAddon align="inline-end">
          <InputGroupText className="text-xs">kg</InputGroupText>
          <InputGroupButton
            size="icon-xs"
            aria-label={`Agregar medio kilo de ${line.name}`}
            disabled={line.quantity >= MAX_QUANTITY}
            onClick={() => onQuantity(Math.min(line.quantity + QUANTITY_STEP, MAX_QUANTITY))}
          >
            <Plus />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {/* En pantallas chicas no cabe: el total de la línea basta. */}
      <span className="hidden w-28 shrink-0 text-right text-sm text-muted-foreground tabular-nums sm:block">
        {formatMoney(line.unitPrice)}/kg
      </span>
      <span className="ml-auto w-24 shrink-0 text-right text-sm font-medium tabular-nums">
        {formatMoney(lineTotal(line.quantity, line.unitPrice))}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Quitar ${line.name}`}
        onClick={onRemove}
      >
        <Trash2 />
      </Button>
    </li>
  );
}
