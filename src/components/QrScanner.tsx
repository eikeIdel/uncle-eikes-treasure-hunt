"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";

/** Wandelt den Inhalt eines QR-Codes in einen App-Pfad /h/<token> um. Fremde Adressen werden abgelehnt. */
export function hintPathFromQr(data: string, origin: string): string | null {
  try {
    const url = new URL(data.trim(), origin);
    if (url.origin !== origin) return null;
    const m = url.pathname.match(/^\/h\/([A-Za-z0-9_-]{6,64})\/?$/);
    return m ? `/h/${m[1]}` : null;
  } catch {
    return null;
  }
}

export default function QrScannerOverlay({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [foreign, setForeign] = useState(false);

  useEffect(() => {
    let scanner: import("qr-scanner").default | null = null;
    let stopped = false;
    (async () => {
      const { default: QrScanner } = await import("qr-scanner");
      if (stopped || !videoRef.current) return;
      // Ohne https gibt der Browser die Kamera gar nicht heraus. Dann gleich das sagen,
      // statt zu behaupten, es gäbe keine Kamera.
      if (!window.isSecureContext) {
        setError(t.scan.needsHttps);
        return;
      }
      if (!(await QrScanner.hasCamera())) {
        setError(t.scan.noCamera);
        return;
      }
      scanner = new QrScanner(
        videoRef.current,
        (result) => {
          const path = hintPathFromQr(result.data, window.location.origin);
          if (path) {
            scanner?.stop();
            if (navigator.vibrate) navigator.vibrate(60);
            onClose();
            router.push(path);
          } else {
            setForeign(true);
          }
        },
        { preferredCamera: "environment", highlightScanRegion: true, highlightCodeOutline: true, returnDetailedScanResult: true },
      );
      try {
        await scanner.start();
      } catch {
        setError(t.scan.cameraFailed);
      }
    })();
    return () => {
      stopped = true;
      scanner?.destroy();
    };
  }, [onClose, router, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label={t.scan.dialog} className="fixed inset-0 z-50 flex flex-col bg-black/90">
      <div className="flex items-center justify-between px-4 pb-2 pt-[max(12px,env(safe-area-inset-top))] text-white">
        <p className="m-0 font-title text-2xl font-bold">{t.scan.aim}</p>
        <button onClick={onClose} className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold" aria-label={t.scan.closeScanner}>
          {t.common.close}
        </button>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
        {(error || foreign) && (
          <div className="absolute inset-x-4 bottom-[max(24px,env(safe-area-inset-bottom))] rounded-lg bg-paper p-4 text-ink">
            {error ?? t.scan.foreign}
          </div>
        )}
      </div>
    </div>
  );
}
