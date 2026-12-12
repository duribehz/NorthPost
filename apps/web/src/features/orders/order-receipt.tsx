import { useEffect, useState, type Ref } from "react";

import type { OrderDetail } from "@/api/generated/models";
import currucucuLogo from "@/assets/currucucu-logo.png";
import { AppLogo } from "@/components/app-logo";
import { Separator } from "@/components/ui/separator";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { formatQuantity } from "./order-math";
import { orderUrl } from "./order-link";
import { paymentLabel, receiptDay } from "./receipt";

const timeFormatter = new Intl.DateTimeFormat("es-MX", { timeStyle: "short", hour12: false });

/**
 * El recibo del pedido (Figma "08 · Recibo"). Es lo que se descarga como imagen o PDF, así que
 * no lleva nada interactivo y usa colores fijos de la marca, no los del tema.
 */
export function OrderReceipt({ order, ref }: { order: OrderDetail; ref?: Ref<HTMLDivElement> }) {
  const delivery = new Date(order.deliveryDate);
  return (
    <div
      ref={ref}
      className="flex w-full max-w-[400px] flex-col gap-4 rounded-lg border bg-card p-6 text-card-foreground shadow-md"
    >
      <img src={currucucuLogo} alt="Currucucú" className="h-16 w-[106px] object-contain" />

      <div className="flex items-center gap-2">
        <AppLogo />
        <div className="flex flex-1 flex-col">
          <span className="text-base leading-6 font-semibold">NorthPost</span>
          <span className="text-xs text-muted-foreground">Cenas navideñas</span>
        </div>
        <span className="font-mono text-[13px] leading-5 font-medium text-primary">
          {receiptDay(order.createdAt)}
        </span>
      </div>

      <Separator />

      <div className="flex flex-col gap-1">
        <h2 className="text-base leading-6 font-semibold">Comprobante de pedido</h2>
        <InfoLine>Cliente: {order.customer.name}</InfoLine>
        <InfoLine>
          Sucursal: {order.branch.name} · Atendió: {order.takenBy.firstName}{" "}
          {order.takenBy.lastName}
        </InfoLine>
        <InfoLine>
          Entrega: {receiptDay(order.deliveryDate)} · Recoger en sucursal a las{" "}
          {timeFormatter.format(delivery)}
        </InfoLine>
      </div>

      <Separator />

      <ul className="flex flex-col gap-2 text-sm">
        {order.items.map((line) => (
          <li key={line.id} className="flex items-start gap-3">
            <span className="flex-1">
              {line.item.name} ·{" "}
              <span className="whitespace-nowrap">
                {formatQuantity(line.quantity)} kg × {formatMoney(line.unitPrice)}
              </span>
            </span>
            <span className="tabular-nums">{formatMoney(line.total)}</span>
          </li>
        ))}
      </ul>

      <Separator />

      <SummaryRow label="Subtotal" value={formatMoney(order.subtotal)} />
      {order.discount > 0 && (
        <SummaryRow label="Descuento" value={`−${formatMoney(order.discount)}`} />
      )}
      <SummaryRow label="Total" value={formatMoney(order.total)} type="total" />
      {order.payments.map((payment, index) => (
        <SummaryRow
          key={payment.id}
          label={`${paymentLabel(index)} · ${receiptDay(payment.paidAt)}`}
          value={formatMoney(payment.amount)}
          type="muted"
        />
      ))}
      <SummaryRow label="Saldo pendiente" value={formatMoney(order.balance)} />

      <OrderQr orderId={order.id} />

      <p className="text-center text-xs text-muted-foreground">¡Gracias por tu pedido!</p>
    </div>
  );
}

function InfoLine({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

function SummaryRow({
  label,
  value,
  type = "default",
}: {
  label: string;
  value: string;
  type?: "default" | "muted" | "total";
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3",
        type === "total" ? "text-base leading-6 font-semibold" : "text-sm",
        type === "muted" && "text-muted-foreground",
      )}
    >
      <span className={cn("flex-1", type === "default" && "text-muted-foreground")}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

/** El QR que lleva al detalle del pedido, igual que el del correo. */
function OrderQr({ orderId }: { orderId: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let current = true;
    void import("qrcode")
      .then((QRCode) =>
        QRCode.toDataURL(orderUrl(orderId), {
          errorCorrectionLevel: "M",
          margin: 1,
          width: 320,
          color: { dark: "#09090b", light: "#ffffff" },
        }),
      )
      .then((url) => current && setSrc(url))
      // Sin QR el recibo dice todo lo demás: no se rompe por esto.
      .catch(() => current && setSrc(undefined));
    return () => {
      current = false;
    };
  }, [orderId]);

  if (!src) return null;
  return (
    <div className="flex flex-col items-center gap-1.5">
      <img src={src} alt="Código QR del pedido" className="size-32" />
      <p className="text-center text-xs text-muted-foreground">
        Muestra este código al recoger tu pedido
      </p>
    </div>
  );
}
