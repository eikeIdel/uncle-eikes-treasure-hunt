import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getOwnedHint, listBlocks, listHints } from "@/lib/hunts";
import { DEFAULT_SETTINGS, parseSettings } from "@/lib/sketch";
import { parseMapData } from "@/lib/mapsketch";
import { getDict } from "@/i18n/server";
import BlockEditor, { type EditorBlock } from "./BlockEditor";
import { deleteHintAction, setHintTitleAction } from "../../../../../actions";
import { hintLabel } from "@/lib/hintLabel";

export default async function HintEditorPage({ params }: PageProps<"/admin/hunts/[id]/hints/[hintId]">) {
  const user = await requireUser();
  const t = await getDict();
  const { id, hintId } = await params;
  const owned = getOwnedHint(user.id, Number(hintId));
  if (!owned || owned.hunt.id !== Number(id)) notFound();
  const { hint, hunt } = owned;
  const total = listHints(hunt.id).length;

  const blocks: EditorBlock[] = listBlocks(hint.id).map((b) =>
    b.type === "text"
      ? { id: b.id, type: "text", text: b.text }
      : b.type === "image"
        ? {
            id: b.id,
            type: "image",
            originalUrl: b.photoOriginalPath ? `/api/files/${b.photoOriginalPath}` : null,
            photoUrl: b.photoPath ? `/api/files/${b.photoPath}` : null,
            settings: parseSettings(b.filterSettings),
          }
        : { id: b.id, type: "map", map: parseMapData(b.mapData), mapUrl: b.mapPath ? `/api/files/${b.mapPath}` : null },
  );

  return (
    <div className="grid gap-6">
      <nav className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/admin/hunts/${hunt.id}`} className="text-sm text-muted hover:text-ink">
          ← {hunt.title}
        </Link>
        <span className="text-sm text-muted">
          {t.admin.hintNofTotal(hint.position, total)}
          {hint.isLast && t.admin.lastHintSuffix}
        </span>
      </nav>

      <h1 className="m-0 font-title text-4xl font-bold leading-none">
        {hint.position === 1 ? t.admin.hintStartHeading : t.admin.hintHeading(hint.position)}
      </h1>
      <p className="-mt-3 text-sm text-muted">
        {hint.position === 1 ? t.admin.hintStartExplain : t.admin.hintExplain(hint.position - 1)}
      </p>

      <form action={setHintTitleAction} className="grid gap-1">
        <input type="hidden" name="hintId" value={hint.id} />
        <label htmlFor="hint-title" className="label-caps">
          {t.admin.hintTitle}
        </label>
        <div className="flex gap-2">
          <input
            id="hint-title"
            name="title"
            className="field min-w-0 flex-1"
            defaultValue={hint.title ?? ""}
            placeholder={hintLabel({ position: hint.position, title: null }, total, t)}
            maxLength={80}
          />
          <button className="btn btn-ghost">{t.common.save}</button>
        </div>
        <small className="text-xs text-muted">{t.admin.hintTitleHelp}</small>
      </form>

      <BlockEditor hintId={hint.id} blocks={blocks} defaultSettings={DEFAULT_SETTINGS} />

      <form action={deleteHintAction} className="mt-4 border-t border-line pt-6">
        <input type="hidden" name="hintId" value={hint.id} />
        <details>
          <summary className="cursor-pointer text-sm text-muted">{t.admin.deleteHint}</summary>
          <p className="my-3 text-sm">{t.admin.deleteHintText}</p>
          <button className="btn btn-danger">{t.admin.deleteHintButton}</button>
        </details>
      </form>
    </div>
  );
}
