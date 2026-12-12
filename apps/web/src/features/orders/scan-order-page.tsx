import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Camera, CameraOff, ImageUp, ScanQrCode, TriangleAlert } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { orderIdFromQr } from "./order-link";

/** Cada cuánto se busca un QR en la imagen de la cámara. */
const SCAN_EVERY_MS = 150;
/** Las fotos grandes se reducen antes de buscar: más rápido y igual de legible. */
const MAX_PHOTO_SIDE = 1600;

type CameraState =
  | { status: "starting" }
  | { status: "scanning" }
  | { status: "unavailable"; reason: "insecure" | "denied" | "missing" | "failed" };

type Decoder = (typeof import("jsqr"))["default"];

/** Busca un QR en lo que hay pintado en el canvas. */
function readQr(decode: Decoder, canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return undefined;
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  return decode(data, width, height, { inversionAttempts: "dontInvert" })?.data;
}

const CAMERA_MESSAGES: Record<
  Extract<CameraState, { status: "unavailable" }>["reason"],
  { title: string; description: string }
> = {
  insecure: {
    title: "La cámara no está disponible aquí",
    description:
      "El navegador solo deja usar la cámara en páginas con https. Mientras, sube una foto del código.",
  },
  denied: {
    title: "No hay permiso para usar la cámara",
    description:
      "Permite el acceso a la cámara en la configuración del navegador y vuelve a intentarlo, o sube una foto del código.",
  },
  missing: {
    title: "No encontramos una cámara",
    description: "Sube una foto del código QR del recibo.",
  },
  failed: {
    title: "No pudimos abrir la cámara",
    description: "Vuelve a intentarlo o sube una foto del código QR del recibo.",
  },
};

export function ScanOrderPage() {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState<CameraState>({ status: "starting" });
  const [attempt, setAttempt] = useState(0);
  const [notAnOrder, setNotAnOrder] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string>();

  /** Si el código es de un pedido, lleva a su detalle; si no, lo avisa. */
  function handleCode(text: string) {
    const orderId = orderIdFromQr(text);
    if (!orderId) {
      setNotAnOrder(true);
      return false;
    }
    void navigate({ to: "/orders/$orderId", params: { orderId } });
    return true;
  }

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera({
        status: "unavailable",
        reason: window.isSecureContext ? "missing" : "insecure",
      });
      return;
    }

    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setCamera({ status: "starting" });

    async function start() {
      try {
        const [media, { default: decode }] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
            audio: false,
          }),
          import("jsqr"),
        ]);
        stream = media;
        if (stopped) return;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = media;
        await video.play();
        setCamera({ status: "scanning" });

        const scan = () => {
          if (stopped) return;
          const canvas = canvasRef.current;
          if (canvas && video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            canvas.getContext("2d")?.drawImage(video, 0, 0);
            const text = readQr(decode, canvas);
            if (text && handleCode(text)) return;
          }
          timer = setTimeout(scan, SCAN_EVERY_MS);
        };
        scan();
      } catch (error) {
        if (stopped) return;
        const name = error instanceof DOMException ? error.name : "";
        setCamera({
          status: "unavailable",
          reason:
            name === "NotAllowedError" || name === "SecurityError"
              ? "denied"
              : name === "NotFoundError" || name === "OverconstrainedError"
                ? "missing"
                : "failed",
        });
      }
    }
    void start();

    return () => {
      stopped = true;
      clearTimeout(timer);
      for (const track of stream?.getTracks() ?? []) track.stop();
    };
    // handleCode solo navega: no hace falta volver a abrir la cámara cuando cambia.
  }, [attempt]);

  async function readPhoto(file: File) {
    setReadingPhoto(true);
    setPhotoError(undefined);
    setNotAnOrder(false);
    try {
      const [bitmap, { default: decode }] = await Promise.all([
        createImageBitmap(file),
        import("jsqr"),
      ]);
      const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const text = readQr(decode, canvas);
      if (!text)
        setPhotoError("No encontramos un código QR en la foto. Intenta con otra más cerca.");
      else handleCode(text);
    } catch {
      setPhotoError("No pudimos abrir esa imagen.");
    } finally {
      setReadingPhoto(false);
    }
  }

  const unavailable = camera.status === "unavailable" ? CAMERA_MESSAGES[camera.reason] : undefined;

  return (
    <div className="flex w-full flex-col gap-6 p-4 sm:p-8">
      <header className="flex flex-col gap-1">
        <Breadcrumb>
          <BreadcrumbList className="text-xs">
            <BreadcrumbItem>NorthPost</BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link to="/orders" />}>Pedidos</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-muted-foreground">Escanear</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <h1 className="text-2xl font-semibold tracking-[-0.5px]">Escanear recibo</h1>
        <p className="text-sm text-muted-foreground">
          Apunta la cámara al código QR del recibo para abrir el pedido.
        </p>
      </header>

      <Card className="w-full max-w-md gap-4 rounded-lg shadow-xs [--card-spacing:--spacing(4)]">
        <CardContent className="flex flex-col gap-4">
          {unavailable ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CameraOff />
                </EmptyMedia>
                <EmptyTitle>{unavailable.title}</EmptyTitle>
                <EmptyDescription>{unavailable.description}</EmptyDescription>
              </EmptyHeader>
              {camera.status === "unavailable" && camera.reason !== "insecure" && (
                <EmptyContent>
                  <Button variant="outline" onClick={() => setAttempt((value) => value + 1)}>
                    <Camera data-icon="inline-start" />
                    Intentar de nuevo
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <div className="relative aspect-square overflow-hidden rounded-md bg-muted">
              <video
                ref={videoRef}
                muted
                playsInline
                className="size-full object-cover"
                aria-label="Vista de la cámara"
              />
              {camera.status === "starting" ? (
                <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Spinner />
                  Abriendo la cámara…
                </div>
              ) : (
                // El recuadro donde poner el código.
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-[18%] rounded-lg border-2 border-white/90 shadow-[0_0_0_9999px_rgb(0_0_0/0.35)]"
                />
              )}
            </div>
          )}
          <canvas ref={canvasRef} className="hidden" />

          {notAnOrder && (
            <Alert>
              <TriangleAlert />
              <AlertTitle>Ese código no es de un pedido</AlertTitle>
              <AlertDescription>Escanea el QR que viene en el recibo del pedido.</AlertDescription>
            </Alert>
          )}
          {photoError && (
            <Alert variant="destructive">
              <TriangleAlert />
              <AlertTitle>{photoError}</AlertTitle>
            </Alert>
          )}

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            aria-label="Foto del código QR"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void readPhoto(file);
            }}
          />
          <Button
            variant="outline"
            className="h-9"
            disabled={readingPhoto}
            onClick={() => fileRef.current?.click()}
          >
            {readingPhoto ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <ImageUp data-icon="inline-start" />
            )}
            Subir foto del código
          </Button>
        </CardContent>
      </Card>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <ScanQrCode className="size-4" aria-hidden />
        El QR viene en el recibo que se descarga o se envía por correo.
      </p>
    </div>
  );
}
