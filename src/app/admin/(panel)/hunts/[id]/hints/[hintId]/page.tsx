import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getOwnedHint, listHints } from "@/lib/hunts";
import { parseSettings } from "@/lib/sketch";
import { parseMapData } from "@/lib/mapsketch";
import HintEditor from "./HintEditor";
import { deleteHintAction } from "../../../../../actions";

export default async function HintEditorPage({ params }: PageProps<"/admin/hunts/[id]/hints/[hintId]">) {
  const user = await requireUser();
  const { id, hintId } = await params;
  const owned = getOwnedHint(user.id, Number(hintId));
  if (!owned || owned.hunt.id !== Number(id)) notFound();
  const { hint, hunt } = owned;
  const total = listHints(hunt.id).length;

  return (
    <div className="grid gap-6">
      <nav className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/admin/hunts/${hunt.id}`} className="text-sm text-muted hover:text-ink">
          ← {hunt.title}
        </Link>
        <span className="text-sm text-muted">
          Hinweis {hint.position} von {total}
          {hint.isLast && " · letzter Hinweis (Ziel)"}
        </span>
      </nav>

      <h1 className="m-0 font-title text-4xl font-bold leading-none">
        {hint.position === 1 ? "Hinweis 1 · Start" : `Hinweis ${hint.position}`}
      </h1>
      <p className="-mt-3 text-sm text-muted">
        {hint.position === 1
          ? "Diesen Hinweis öffnet der Start-Code, den die Spielenden zu Beginn bekommen."
          : `Den Code für diesen Hinweis hängst du an den Ort, den Hinweis ${hint.position - 1} beschreibt.`}
      </p>

      <HintEditor
        hintId={hint.id}
        initialText={hint.text}
        originalUrl={hint.photoOriginalPath ? `/api/files/${hint.photoOriginalPath}` : null}
        initialSettings={parseSettings(hint.filterSettings)}
        initialMap={parseMapData(hint.mapData)}
        hasMap={!!hint.mapPath}
      />

      <form action={deleteHintAction} className="mt-4 border-t border-line pt-6">
        <input type="hidden" name="hintId" value={hint.id} />
        <details>
          <summary className="cursor-pointer text-sm text-muted">Hinweis löschen …</summary>
          <p className="my-3 text-sm">
            Die folgenden Hinweise rücken auf und bekommen neue QR-Codes. Danach musst du deren Codes neu drucken.
          </p>
          <button className="btn btn-danger">Hinweis endgültig löschen</button>
        </details>
      </form>
    </div>
  );
}
