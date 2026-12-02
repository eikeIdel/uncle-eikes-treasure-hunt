"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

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
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [foreign, setForeign] = useState(false);

  useEffect(() => {
    let scanner: import("qr-scanner").default | null = null;
    let stopped = false;
    (async () => {
      const { default: QrScanner } = await import("qr-scanner");
      if (stopped || !videoRef.current) return;
      if (!(await QrScanner.hasCamera())) {
        setError("Ich finde keine Kamera. Erlaube den Kamerazugriff oder öffne die Seite auf dem Handy.");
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
        setError(
          window.isSecureContext
            ? "Die Kamera ließ sich nicht starten. Bitte erlaube den Zugriff in den Browser-Einstellungen."
            : "Die Kamera geht nur über eine sichere Verbindung (https).",
        );
      }
    })();
    return () => {
      stopped = true;
      scanner?.destroy();
    };
  }, [onClose, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label="QR-Code scannen" className="fixed inset-0 z-50 flex flex-col bg-black/90">
      <div className="flex items-center justify-between px-4 pb-2 pt-[max(12px,env(safe-area-inset-top))] text-white">
        <p className="m-0 font-title text-2xl font-bold">Halte die Kamera auf den Code</p>
        <button onClick={onClose} className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold" aria-label="Scanner schließen">
          Schließen
        </button>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
        {(error || foreign) && (
          <div className="absolute inset-x-4 bottom-[max(24px,env(safe-area-inset-bottom))] rounded-lg bg-paper p-4 text-ink">
            {error ?? "Das ist kein Code aus dieser Schnitzeljagd. Such weiter!"}
          </div>
        )}
      </div>
    </div>
  );
}
