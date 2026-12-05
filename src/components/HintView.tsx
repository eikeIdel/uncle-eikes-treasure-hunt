/* eslint-disable @next/next/no-img-element */
import { useT } from "@/i18n/client";
import type { PublicHint } from "@/lib/hunts";
import OwnHuntInvite from "./OwnHuntInvite";

export default function HintView({ hint }: { hint: PublicHint }) {
  const t = useT();
  return (
    <article className="paper grid gap-5 p-5 sm:p-8">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="m-0 font-title text-4xl font-bold leading-none">{hint.isLast ? t.play.lastHint : t.play.hintN(hint.position)}</h1>
        <span className="font-hand text-lg text-muted">{t.play.nOfTotal(hint.position, hint.total)}</span>
      </header>

      {hint.blocks.map((b, i) =>
        b.type === "text" ? (
          <p key={i} className="m-0 whitespace-pre-line font-hand text-[1.45rem] leading-snug">
            {b.text}
          </p>
        ) : b.type === "image" ? (
          <div key={i} className="taped mx-auto w-full max-w-2xl">
            <img src={b.url} alt={t.play.photoAlt} />
          </div>
        ) : (
          <figure key={i} className="m-0 grid gap-1">
            <img src={b.url} alt={t.play.mapAlt} className="mx-auto w-full max-w-2xl rotate-[0.4deg] bg-white shadow-md" />
          </figure>
        ),
      )}

      {hint.isLast && (
        <>
          <p className="m-0 rounded-lg bg-ok-soft px-4 py-3 text-center font-title text-3xl font-bold text-ok">{t.play.goalReached}</p>
          {hint.invite && <OwnHuntInvite href={hint.invite} />}
        </>
      )}
    </article>
  );
}
