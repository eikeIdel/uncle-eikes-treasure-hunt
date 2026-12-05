import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { blocksByHint, getHunt, hintSummary, listHints } from "@/lib/hunts";
import { getDict } from "@/i18n/server";
import SortableHintList from "@/components/SortableHintList";
import { createHintAction, deleteHuntAction, renameHuntAction } from "../../../actions";

export default async function HuntPage({ params }: PageProps<"/admin/hunts/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const hunt = getHunt(user.id, Number(id));
  if (!hunt) notFound();
  const hints = listHints(hunt.id);
  const blocks = blocksByHint(hints.map((h) => h.id));
  const t = await getDict();

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <form action={renameHuntAction} className="flex min-w-0 flex-1 items-end gap-2">
          <input type="hidden" name="huntId" value={hunt.id} />
          <label className="grid min-w-0 flex-1 gap-1">
            <span className="label-caps">{t.admin.hunt}</span>
            <input
              name="title"
              defaultValue={hunt.title}
              maxLength={120}
              aria-label={t.admin.huntTitleAria}
              className="w-full min-w-0 rounded-md border border-transparent bg-transparent px-1 font-title text-4xl font-bold leading-none hover:border-line focus:border-accent focus:bg-paper focus:outline-none"
            />
          </label>
          <button className="btn btn-ghost">{t.common.save}</button>
        </form>
        <div className="flex flex-wrap gap-2">
          <Link href={`/admin/hunts/${hunt.id}/qr`} className="btn btn-ghost">
            {t.admin.qrCodes}
          </Link>
          <Link href={`/play/${hunt.publicId}`} className="btn btn-ghost" target="_blank">
            {t.admin.playerView}
          </Link>
        </div>
      </div>

      {hunt.needsReprint && hints.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e3b7ad] bg-danger-soft px-4 py-3 text-danger">
          <p className="m-0">
            <strong>{t.admin.reprintBannerStrong}</strong> {t.admin.reprintBanner}
          </p>
          <Link href={`/admin/hunts/${hunt.id}/qr`} className="btn btn-danger">
            {t.admin.toPrintSheet}
          </Link>
        </div>
      )}

      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="label-caps m-0">{t.admin.hintsInOrder}</h2>
          <form action={createHintAction}>
            <input type="hidden" name="huntId" value={hunt.id} />
            <button className="btn btn-primary">{t.admin.newHint}</button>
          </form>
        </div>
        {hints.length === 0 ? (
          <p className="paper p-6 text-center text-muted">
            {t.admin.noHints}
          </p>
        ) : (
          <SortableHintList
            huntId={hunt.id}
            hints={hints.map((h) => ({
              id: h.id,
              position: h.position,
              title: h.title,
              isLast: h.isLast,
              ...hintSummary(blocks.get(h.id) ?? []),
            }))}
          />
        )}
        {hints.length > 1 && (
          <p className="text-sm text-muted">{t.admin.dragTip}</p>
        )}
      </section>

      <form action={deleteHuntAction} className="mt-6 border-t border-line pt-6">
        <input type="hidden" name="huntId" value={hunt.id} />
        <details>
          <summary className="cursor-pointer text-sm text-muted">{t.admin.deleteHunt}</summary>
          <p className="my-3 text-sm">{t.admin.deleteHuntText}</p>
          <button className="btn btn-danger">{t.admin.deleteHuntButton}</button>
        </details>
      </form>
    </div>
  );
}
