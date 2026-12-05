"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { useT } from "@/i18n/client";

const QrScannerOverlay = dynamic(() => import("./QrScanner"), { ssr: false });

export default function ScanButton({ label }: { label?: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-sketch px-8 py-3 text-3xl">
        {label ?? t.scan.button}
      </button>
      {open && <QrScannerOverlay onClose={close} />}
    </>
  );
}
