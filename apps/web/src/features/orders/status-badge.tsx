import type { OrderSummaryPaymentStatus, OrderSummaryStatus } from "@/api/generated/models";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "./labels";

/** El color de cada estado: el mismo en las etiquetas y en el dashboard. */
export const ORDER_STATUS_COLORS: Record<OrderSummaryStatus, string> = {
  captured: "bg-blue-700 dark:bg-blue-600",
  in_preparation: "bg-violet-700 dark:bg-violet-600",
  delivered: "bg-zinc-900 dark:bg-zinc-700",
};

const PAYMENT_STATUS_COLORS: Record<OrderSummaryPaymentStatus, string> = {
  no_advance: "bg-primary",
  pending_balance: "bg-amber-700 dark:bg-amber-600",
  paid: "bg-green-700 dark:bg-green-600",
};

function StatusBadge({ label, className }: { label: string; className: string }) {
  return (
    <Badge className={cn("gap-1.5 text-white", className)}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {label}
    </Badge>
  );
}

export function OrderStatusBadge({ status }: { status: OrderSummaryStatus }) {
  return (
    <StatusBadge label={ORDER_STATUS_LABELS[status]} className={ORDER_STATUS_COLORS[status]} />
  );
}

export function PaymentStatusBadge({ status }: { status: OrderSummaryPaymentStatus }) {
  return (
    <StatusBadge label={PAYMENT_STATUS_LABELS[status]} className={PAYMENT_STATUS_COLORS[status]} />
  );
}
