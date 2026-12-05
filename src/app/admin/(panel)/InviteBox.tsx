"use client";

import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { useInlineConfirm } from "@/components/InlineConfirm";
import { regenerateInviteAction } from "../actions";

/** Eigener, dauerhafter Einladungslink mit Kopieren und Neu-Erzeugen. */
export default function InviteBox({ link }: { link: string | null }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const [ask, confirmUi] = useInlineConfirm();
  const regenerate = () => start(() => regenerateInviteAction());

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* Zwischenablage gesperrt: Feld ist markierbar */
    }
  }

  return (
    <section className="paper grid gap-3 p-4">
      <h2 className="label-caps m-0">{t.invite.heading}</h2>
      <p className="m-0 text-sm text-muted">{link ? t.invite.text : t.invite.none}</p>
      {link ? (
        <>
          <div className="flex flex-wrap gap-2">
            <input
              readOnly
              value={link}
              aria-label={t.invite.linkLabel}
              onFocus={(e) => e.currentTarget.select()}
              className="field min-w-0 flex-1 font-mono text-xs"
            />
            <button type="button" className="btn btn-primary" onClick={copy}>
              {copied ? t.invite.copied : t.invite.copy}
            </button>
            <button type="button" className="btn btn-ghost" disabled={pending} onClick={() => ask(t.invite.regenerateConfirm, regenerate)}>
              {t.invite.regenerate}
            </button>
          </div>
          {confirmUi}
        </>
      ) : (
        <button type="button" className="btn btn-primary justify-self-start" disabled={pending} onClick={regenerate}>
          {t.invite.create}
        </button>
      )}
    </section>
  );
}
