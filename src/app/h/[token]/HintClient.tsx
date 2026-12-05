"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import HintView from "@/components/HintView";
import ScanButton from "@/components/ScanButton";
import LangSwitch from "@/components/LangSwitch";
import { useT } from "@/i18n/client";
import { addFound, allFoundTokens } from "@/lib/progress";
import type { PublicHint } from "@/lib/hunts";

type State =
  | { kind: "loading" }
  | { kind: "ok"; hint: PublicHint }
  | { kind: "not-yet"; huntId?: string }
  | { kind: "error"; message: string };

export default function HintClient({ token }: { token: string }) {
  const t = useT();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/play/hint", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token, found: allFoundTokens() }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (res.ok) {
          addFound(data.hint.hunt.publicId, data.hint.token);
          setState({ kind: "ok", hint: data.hint });
        } else if (data.error === "not-yet") {
          setState({ kind: "not-yet", huntId: data.hunt?.publicId });
        } else {
          setState({ kind: "error", message: data.error === "unknown" ? t.play.unknownCode : t.common.somethingWrong });
        }
      } catch {
        if (!cancelled) setState({ kind: "error", message: t.common.noConnection });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, t]);

  const huntId = state.kind === "ok" ? state.hint.hunt.publicId : state.kind === "not-yet" ? state.huntId : undefined;

  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 pb-[max(32px,env(safe-area-inset-bottom))] pt-[max(16px,env(safe-area-inset-top))]">
      <nav className="flex min-h-10 items-center justify-between gap-3">
        {huntId ? (
          <Link href={`/play/${huntId}`} className="inline-flex items-center gap-2 font-hand text-xl" aria-label={t.play.toOverview}>
            <span aria-hidden className="text-2xl">←</span> {t.play.overview}
          </Link>
        ) : (
          <span />
        )}
        <LangSwitch />
      </nav>

      {state.kind === "loading" && <p className="py-20 text-center font-hand text-2xl text-muted">{t.play.unfolding}</p>}

      {state.kind === "ok" && <HintView hint={state.hint} />}

      {state.kind === "not-yet" && (
        <div className="paper grid gap-3 p-6 text-center">
          <p className="m-0 font-title text-4xl font-bold leading-tight">{t.play.notSoFast}</p>
          <p className="m-0 font-hand text-2xl">{t.play.notYet}</p>
        </div>
      )}

      {state.kind === "error" && (
        <div className="paper grid gap-3 p-6 text-center">
          <p className="m-0 font-title text-3xl font-bold">{t.play.hm}</p>
          <p className="m-0 font-hand text-xl">{state.message}</p>
        </div>
      )}

      {state.kind !== "loading" && !(state.kind === "ok" && state.hint.isLast) && (
        <div className="grid place-items-center py-2">
          <ScanButton />
        </div>
      )}
    </main>
  );
}
