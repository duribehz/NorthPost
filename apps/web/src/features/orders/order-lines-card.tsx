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
} from "@/components/ui/input-group";
import { formatMoney } from "@/lib/money";
import { MAX_QUANTITY, parseQuantity, type DraftLine } from "./order-math";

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
              ? { ...line, quantity: Math.min(line.quantity + 1, MAX_QUANTITY) }
              : line,
          )
        : [...lines, { itemId: item.id, name: item.name, unitPrice: item.price, quantity: 1 }],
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
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3 last:border-b-0 sm:flex-nowrap sm:px-2">
      <span className="min-w-0 flex-1 basis-full truncate text-sm font-medium sm:basis-auto">
        {line.name}
      </span>
      <InputGroup className="w-[116px] shrink-0">
        <InputGroupAddon align="inline-start">
          <InputGroupButton
            size="icon-xs"
            aria-label={`Quitar uno de ${line.name}`}
            disabled={line.quantity <= 1}
            onClick={() => onQuantity(line.quantity - 1)}
          >
            <Minus />
          </InputGroupButton>
        </InputGroupAddon>
        <InputGroupInput
          value={typed ?? String(line.quantity)}
          onChange={(event) => {
            setTyped(event.target.value);
            const quantity = parseQuantity(event.target.value);
            if (quantity !== null) onQuantity(quantity);
          }}
          onBlur={() => setTyped(undefined)}
          inputMode="numeric"
          aria-label={`Cantidad de ${line.name}`}
          className="text-center tabular-nums"
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label={`Agregar uno de ${line.name}`}
            disabled={line.quantity >= MAX_QUANTITY}
            onClick={() => onQuantity(line.quantity + 1)}
          >
            <Plus />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {/* En pantallas chicas no cabe: el total de la línea basta. */}
      <span className="hidden w-24 shrink-0 text-right text-sm text-muted-foreground tabular-nums sm:block">
        {formatMoney(line.unitPrice)}
      </span>
      <span className="ml-auto w-24 shrink-0 text-right text-sm font-medium tabular-nums sm:ml-0">
        {formatMoney(line.unitPrice * line.quantity)}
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
