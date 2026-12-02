import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getHunt, listHints } from "@/lib/hunts";
import SortableHintList from "@/components/SortableHintList";
import { createHintAction, deleteHuntAction, renameHuntAction } from "../../../actions";

export default async function HuntPage({ params }: PageProps<"/admin/hunts/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const hunt = getHunt(user.id, Number(id));
  if (!hunt) notFound();
  const hints = listHints(hunt.id);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <form action={renameHuntAction} className="flex min-w-0 flex-1 items-end gap-2">
          <input type="hidden" name="huntId" value={hunt.id} />
          <label className="grid min-w-0 flex-1 gap-1">
            <span className="label-caps">Schnitzeljagd</span>
            <input
              name="title"
              defaultValue={hunt.title}
              maxLength={120}
              aria-label="Titel der Schnitzeljagd"
              className="w-full min-w-0 rounded-md border border-transparent bg-transparent px-1 font-title text-4xl font-bold leading-none hover:border-line focus:border-accent focus:bg-paper focus:outline-none"
            />
          </label>
          <button className="btn btn-ghost">Speichern</button>
        </form>
        <div className="flex flex-wrap gap-2">
          <Link href={`/admin/hunts/${hunt.id}/qr`} className="btn btn-ghost">
            QR-Codes
          </Link>
          <Link href={`/play/${hunt.publicId}`} className="btn btn-ghost" target="_blank">
            Spieler-Ansicht
          </Link>
        </div>
      </div>

      {hunt.needsReprint && hints.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e3b7ad] bg-danger-soft px-4 py-3 text-danger">
          <p className="m-0">
            <strong>QR-Codes neu drucken.</strong> Die Reihenfolge hat sich geändert. Alte, schon gedruckte Codes
            verschobener Hinweise gelten nicht mehr.
          </p>
          <Link href={`/admin/hunts/${hunt.id}/qr`} className="btn btn-danger">
            Zum Druckbogen
          </Link>
        </div>
      )}

      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="label-caps m-0">Hinweise in Reihenfolge</h2>
          <form action={createHintAction}>
            <input type="hidden" name="huntId" value={hunt.id} />
            <button className="btn btn-primary">+ Neuer Hinweis</button>
          </form>
        </div>
        {hints.length === 0 ? (
          <p className="paper p-6 text-center text-muted">
            Noch keine Hinweise. Hinweis 1 bekommt den Start-Code, den du den Spielenden gibst.
          </p>
        ) : (
          <SortableHintList
            huntId={hunt.id}
            hints={hints.map((h) => ({
              id: h.id,
              position: h.position,
              text: h.text,
              isLast: h.isLast,
              thumb: h.photoPath ?? h.mapPath,
            }))}
          />
        )}
        {hints.length > 1 && (
          <p className="text-sm text-muted">Zum Umsortieren eine Karte am Griff ⠿ ziehen, auch per Touch.</p>
        )}
      </section>

      <form action={deleteHuntAction} className="mt-6 border-t border-line pt-6">
        <input type="hidden" name="huntId" value={hunt.id} />
        <details>
          <summary className="cursor-pointer text-sm text-muted">Schnitzeljagd löschen …</summary>
          <p className="my-3 text-sm">Löscht die Jagd mit allen Hinweisen und Bildern endgültig.</p>
          <button className="btn btn-danger">Endgültig löschen</button>
        </details>
      </form>
    </div>
  );
}
