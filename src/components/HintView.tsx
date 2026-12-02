/* eslint-disable @next/next/no-img-element */
import type { PublicHint } from "@/lib/hunts";

export default function HintView({ hint }: { hint: PublicHint }) {
  return (
    <article className="paper grid gap-5 p-5 sm:p-8">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="m-0 font-title text-4xl font-bold leading-none">
          {hint.isLast ? "Letzter Hinweis" : `Hinweis ${hint.position}`}
        </h1>
        <span className="font-hand text-lg text-muted">
          {hint.position} von {hint.total}
        </span>
      </header>

      {hint.photoUrl && (
        <div className="taped mx-auto w-full max-w-2xl">
          <img src={hint.photoUrl} alt="Skizze vom Ort des Hinweises" />
        </div>
      )}

      {hint.text.trim() && (
        <p className="m-0 whitespace-pre-line font-hand text-[1.45rem] leading-snug">{hint.text}</p>
      )}

      {hint.mapUrl && (
        <figure className="m-0 grid gap-1">
          <img
            src={hint.mapUrl}
            alt="Handgezeichnete Karte zum Ort"
            className="mx-auto w-full max-w-2xl rotate-[0.4deg] bg-white shadow-md"
          />
        </figure>
      )}

      {hint.isLast && (
        <p className="m-0 rounded-lg bg-ok-soft px-4 py-3 text-center font-title text-3xl font-bold text-ok">
          Ziel erreicht! 🎉
        </p>
      )}
    </article>
  );
}
