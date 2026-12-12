import { useRef, useState } from "react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArrowLeft, ClipboardX, Download, ImageDown, Mail, RefreshCw } from "lucide-react";

import { useGetOrdersOrderId } from "@/api/generated/orders/orders";
import { ApiError } from "@/api/http-client";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { getApiErrorCode } from "@/lib/api-error";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { OrderReceipt } from "./order-receipt";
import { paidOn, receiptDay, receiptFileName } from "./receipt";
import { SendReceiptDialog } from "./send-receipt-dialog";

const route = getRouteApi("/orders/$orderId_/receipt");

/** Más píxeles que la pantalla, para que se lea bien al imprimir o al hacer zoom. */
const PIXEL_RATIO = 3;

type Format = "png" | "pdf";

export function ReceiptPage() {
  const { orderId } = route.useParams();
  const orderQuery = useGetOrdersOrderId<ApiError>(orderId);
  const order = orderQuery.data?.status === 200 ? orderQuery.data.data.data : undefined;
  const receiptRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState<Format>();
  const [sending, setSending] = useState(false);

  async function download(format: Format) {
    const node = receiptRef.current;
    if (!node || !order) return;
    setDownloading(format);
    try {
      const { toPng } = await import("html-to-image");
      // La sombra queda fuera del recibo y el fondo blanco evita esquinas transparentes.
      const image = await toPng(node, {
        pixelRatio: PIXEL_RATIO,
        backgroundColor: "#ffffff",
        style: { boxShadow: "none", borderRadius: "0", margin: "0" },
      });
      const fileName = receiptFileName(order);
      if (format === "png") {
        const link = document.createElement("a");
        link.href = image;
        link.download = `${fileName}.png`;
        link.click();
      } else {
        const { jsPDF } = await import("jspdf");
        // Una página del tamaño del recibo (1 px de pantalla = 0.75 pt).
        const width = node.offsetWidth * 0.75;
        const height = node.offsetHeight * 0.75;
        const pdf = new jsPDF({
          unit: "pt",
          format: [width, height],
          orientation: height >= width ? "portrait" : "landscape",
        });
        pdf.addImage(image, "PNG", 0, 0, width, height);
        pdf.save(`${fileName}.pdf`);
      }
    } catch {
      toast.error("No pudimos generar el recibo. Inténtalo de nuevo.");
    } finally {
      setDownloading(undefined);
    }
  }

  if (!order) {
    const code = getApiErrorCode(orderQuery.error);
    return (
      <div className="flex w-full flex-col items-center gap-6 p-4 sm:p-8">
        {code === "ORDER_NOT_FOUND" || code === "VALIDATION_ERROR" ? (
          <Empty className="w-full border bg-card">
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
        ) : orderQuery.error ? (
          <Empty className="w-full border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <RefreshCw />
              </EmptyMedia>
              <EmptyTitle>No pudimos cargar el recibo</EmptyTitle>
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
            <Skeleton className="h-11 w-full max-w-[400px]" />
            <Skeleton className="h-[600px] w-full max-w-[400px] rounded-lg" />
          </>
        )}
      </div>
    );
  }

  const paidDay = paidOn(order);
  const paymentSummary = paidDay
    ? `Pagado ${receiptDay(paidDay)}`
    : order.payments.length > 0
      ? `Debe ${formatMoney(order.balance)}`
      : "Sin anticipo";

  return (
    <div className="flex w-full flex-col items-center gap-6 px-4 py-8 sm:py-16">
      <header className="flex w-full max-w-[400px] flex-col gap-3">
        <Link
          to="/orders/$orderId"
          params={{ orderId: order.id }}
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2.5 self-start")}
        >
          <ArrowLeft data-icon="inline-start" />
          Volver al pedido
        </Link>
        <div className="flex flex-col gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="truncate text-xl font-semibold">Recibo · {order.customer.name}</h1>
            <p className="text-[13px] text-muted-foreground">
              Pedido del {receiptDay(order.createdAt)} · {paymentSummary}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setSending(true)}>
              <Mail data-icon="inline-start" />
              Enviar por correo
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={downloading !== undefined}
              onClick={() => void download("png")}
            >
              {downloading === "png" ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <ImageDown data-icon="inline-start" />
              )}
              Imagen
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={downloading !== undefined}
              onClick={() => void download("pdf")}
            >
              {downloading === "pdf" ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Download data-icon="inline-start" />
              )}
              Descargar PDF
            </Button>
          </div>
        </div>
      </header>

      <OrderReceipt ref={receiptRef} order={order} />

      <SendReceiptDialog order={order} open={sending} onOpenChange={setSending} />
    </div>
  );
}
