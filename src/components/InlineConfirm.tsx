"use client";

import { useState } from "react";
import { useT } from "@/i18n/client";

/**
 * Rückfrage direkt auf der Seite statt `window.confirm`. Manche eingebetteten Browser
 * zeigen native Dialoge nicht an und werten sie stillschweigend als „Abbrechen“.
 * Gibt `ask(text, action)` und das Element zurück, das die Komponente an passender Stelle anzeigt.
 */
export function useInlineConfirm() {
  const t = useT();
  const [pending, setPending] = useState<{ text: string; run: () => void } | null>(null);

  const ask = (text: string, run: () => void) => setPending({ text, run });

  const ui = pending && (
    <div role="alertdialog" aria-label={pending.text} className="flex flex-wrap items-center gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
      <span className="min-w-0 flex-1">{pending.text}</span>
      <button
        type="button"
        className="btn btn-danger"
        onClick={() => {
          const run = pending.run;
          setPending(null);
          run();
        }}
      >
        {t.common.yes}
      </button>
      <button type="button" className="btn btn-ghost" onClick={() => setPending(null)}>
        {t.common.cancel}
      </button>
    </div>
  );

  return [ask, ui] as const;
}
