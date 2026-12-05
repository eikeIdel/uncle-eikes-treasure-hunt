"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LOCALES } from "@/i18n";
import { useLocale, useT } from "@/i18n/client";
import { setLocaleAction } from "@/i18n/actions";

/** Umschalter Deutsch/Englisch. Die Wahl landet in einem Cookie. */
export default function LangSwitch({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label={t.lang.label} className={`inline-flex rounded-full border border-line bg-paper p-0.5 text-xs font-semibold ${className}`}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          title={t.lang[l]}
          aria-pressed={locale === l}
          disabled={pending}
          onClick={() =>
            start(async () => {
              await setLocaleAction(l);
              router.refresh();
            })
          }
          className={`rounded-full px-2.5 py-1 uppercase ${locale === l ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
