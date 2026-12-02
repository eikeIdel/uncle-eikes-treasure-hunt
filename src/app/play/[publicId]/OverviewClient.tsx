"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import Link from "next/link";
import ScanButton from "@/components/ScanButton";
import { foundTokens, removeStale } from "@/lib/progress";
import type { PublicHint } from "@/lib/hunts";

type Data = { hunt: { publicId: string; title: string; total: number }; hints: PublicHint[] };

export default function OverviewClient({ publicId }: { publicId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/play/found", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ publicId, tokens: foundTokens(publicId) }),
        });
        const json = await res.json();
        if (!res.ok) return setError(json.error ?? "Schnitzeljagd nicht gefunden.");
        removeStale(publicId, json.stale ?? []);
        setData(json);
      } catch {
        setError("Keine Verbindung. Prüf dein Internet und lade die Seite neu.");
      }
    })();
  }, [publicId]);

  const done = data && data.hints.at(-1)?.isLast;

  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 pb-[max(32px,env(safe-area-inset-bottom))] pt-[max(24px,env(safe-area-inset-top))]">
      {error && <p className="paper p-6 text-center font-hand text-xl">{error}</p>}
      {!data && !error && <p className="py-20 text-center font-hand text-2xl text-muted">Blättere im Notizbuch …</p>}

      {data && (
        <>
          <header className="grid gap-1">
            <h1 className="m-0 font-title text-5xl font-bold leading-none">{data.hunt.title}</h1>
            <p className="m-0 font-hand text-xl text-muted">
              {data.hints.length === 0
                ? "Noch nichts gefunden. Scanne deinen Start-Code!"
                : done
                  ? `Alle ${data.hunt.total} Hinweise gefunden. Geschafft!`
                  : `${data.hints.length} von ${data.hunt.total} Hinweisen gefunden`}
            </p>
          </header>

          {data.hints.length > 0 && (
            <ol className="grid gap-4">
              {data.hints.map((h) => (
                <li key={h.token}>
                  <Link href={`/h/${h.token}`} className="paper flex items-center gap-4 p-4 transition hover:-rotate-[0.4deg]">
                    <span className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink font-title text-2xl font-bold">
                      {h.position}
                    </span>
                    <span className="line-clamp-2 min-w-0 flex-1 font-hand text-xl leading-snug">
                      {h.text.trim() || (h.isLast ? "Das Ziel" : `Hinweis ${h.position}`)}
                    </span>
                    {(h.photoUrl || h.mapUrl) && (
                      <img src={(h.photoUrl || h.mapUrl)!} alt="" className="h-16 w-20 shrink-0 rounded-sm bg-white object-cover shadow-sm" />
                    )}
                  </Link>
                </li>
              ))}
            </ol>
          )}

          {!done && (
            <div className="grid place-items-center py-4">
              <ScanButton />
            </div>
          )}
        </>
      )}
    </main>
  );
}
