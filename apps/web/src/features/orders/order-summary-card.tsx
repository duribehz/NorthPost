import type { AddPaymentMethod } from "@/api/generated/models";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { formatMoney } from "@/lib/money";
import { PAYMENT_METHOD_LABELS } from "./labels";

type OrderSummaryCardProps = {
  subtotal: number;
  /** null cuando el descuento capturado no es válido. */
  discount: number | null;
  discountLabel: string;
  advance: number | null;
  method: AddPaymentMethod | undefined;
};

export function OrderSummaryCard({
  subtotal,
  discount,
  discountLabel,
  advance,
  method,
}: OrderSummaryCardProps) {
  const total = subtotal - (discount ?? 0);
  const paid = advance ?? 0;
  const balance = total - paid;
  const isPaid = total > 0 && balance <= 0;

  return (
    <Card className="gap-4 rounded-lg shadow-xs [--card-spacing:--spacing(6)]">
      <CardHeader className="flex items-center justify-between">
        <CardTitle className="text-base font-semibold">Resumen del pedido</CardTitle>
        {total > 0 && (
          <Badge
            className={
              isPaid
                ? "bg-green-700 text-white dark:bg-green-600"
                : "bg-amber-700 text-white dark:bg-amber-600"
            }
          >
            {isPaid ? "Pagado" : "Saldo pendiente"}
          </Badge>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <Row label="Subtotal" value={formatMoney(subtotal)} />
        {discount !== null && discount > 0 && (
          <Row
            label={discountLabel}
            value={`−${formatMoney(discount)}`}
            valueClassName="text-green-700 dark:text-green-500"
          />
        )}
        <Separator />
        <div className="flex items-center justify-between text-base font-semibold">
          <span>Total</span>
          <span className="tabular-nums">{formatMoney(total)}</span>
        </div>
        <Separator />
        <Row
          label={method && paid > 0 ? `Anticipo · ${PAYMENT_METHOD_LABELS[method]}` : "Anticipo"}
          value={formatMoney(paid)}
          muted
        />
        <Row label="Saldo pendiente" value={formatMoney(Math.max(balance, 0))} />
      </CardContent>
    </Card>
  );
}

function Row({
  label,
  value,
  muted,
  valueClassName,
}: {
  label: string;
  value: string;
  muted?: boolean;
  valueClassName?: string;
}) {
  return (
    <div className={muted ? "flex justify-between text-muted-foreground" : "flex justify-between"}>
      <span className={muted ? undefined : "text-muted-foreground"}>{label}</span>
      <span className={valueClassName ?? "tabular-nums"}>{value}</span>
    </div>
  );
}
