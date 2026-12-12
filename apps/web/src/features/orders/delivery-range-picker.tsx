import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { es } from "react-day-picker/locale";
import { CalendarIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { fromDayString, toDayString } from "./orders-search";

const shortDayFormatter = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });

/**
 * Un rango de días "yyyy-mm-dd". El primer clic empieza un rango nuevo y el segundo lo cierra;
 * si se cierra el calendario tras un solo clic, el rango es ese día.
 */
export function DeliveryRangePicker({
  from,
  to,
  onChange,
  placeholder = "Fecha de entrega",
  className,
}: {
  from?: string;
  to?: string;
  onChange: (from?: string, to?: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const selected: DateRange | undefined = from
    ? { from: fromDayString(from), to: to ? fromDayString(to) : undefined }
    : undefined;
  const label = selected?.from
    ? selected.to && toDayString(selected.to) !== from
      ? `${shortDayFormatter.format(selected.from)} – ${shortDayFormatter.format(selected.to)}`
      : shortDayFormatter.format(selected.from)
    : placeholder;
  const [open, setOpen] = useState(false);
  // El rango a medio elegir; se aplica hasta tener las dos puntas o al cerrar.
  const [draft, setDraft] = useState<DateRange>();

  function commit(range?: DateRange) {
    const start = range?.from ? toDayString(range.from) : undefined;
    const end = range?.to ? toDayString(range.to) : start;
    onChange(start, end);
  }

  function changeOpen(next: boolean) {
    if (!next && draft) commit(draft);
    setDraft(undefined);
    setOpen(next);
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            className={cn(
              "h-9 w-full justify-start bg-background font-normal data-[empty=true]:text-muted-foreground sm:w-52",
              className,
            )}
            data-empty={!from}
          />
        }
      >
        <CalendarIcon data-icon="inline-start" />
        {label}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="range"
          resetOnSelect
          locale={es}
          selected={draft ?? selected}
          defaultMonth={selected?.from}
          onSelect={(range) => {
            if (!range?.from) {
              // Se quitó la selección: sin filtro.
              setDraft(undefined);
              commit(undefined);
            } else if (draft?.from && range.to) {
              setDraft(undefined);
              commit(range);
              setOpen(false);
            } else {
              setDraft({ from: range.from, to: undefined });
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
