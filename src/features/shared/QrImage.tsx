import { useEffect, useRef } from "react";
import QRCode from "qrcode";

export function QrImage({ value, size = 240 }: { value: string; size?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvas.current) return;
    void QRCode.toCanvas(canvas.current, value, {
      width: size,
      margin: 1,
      errorCorrectionLevel: "M",
    });
  }, [value, size]);

  return (
    <canvas
      ref={canvas}
      width={size}
      height={size}
      className="mx-auto h-auto max-w-full rounded-xl border-2 border-line bg-white"
      aria-label="QR code"
    />
  );
}
