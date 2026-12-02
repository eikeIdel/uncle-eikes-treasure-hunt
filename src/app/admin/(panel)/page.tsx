import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listHints, listHunts } from "@/lib/hunts";
import { createHuntAction } from "../actions";

export default async function AdminHome() {
  const user = await requireUser();
  const hunts = listHunts(user.id);

  return (
    <div className="grid gap-6">
      <h1 className="font-title text-4xl font-bold leading-none">Deine Schnitzeljagden</h1>

      <form action={createHuntAction} className="paper flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <label className="grid flex-1 gap-1 text-sm font-semibold">
          Neue Schnitzeljagd
          <input className="field" name="title" placeholder="z. B. Geburtstag im Stadtpark" maxLength={120} />
        </label>
        <button className="btn btn-primary">Anlegen</button>
      </form>

      {hunts.length === 0 ? (
        <p className="text-muted">Noch keine Schnitzeljagd. Leg oben deine erste an.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {hunts.map((h) => {
            const count = listHints(h.id).length;
            return (
              <li key={h.id}>
                <Link href={`/admin/hunts/${h.id}`} className="paper block p-4 transition hover:-rotate-[0.4deg]">
                  <span className="font-title text-2xl font-bold leading-tight">{h.title}</span>
                  <span className="mt-1 block text-sm text-muted">
                    {count === 1 ? "1 Hinweis" : `${count} Hinweise`}
                    {h.needsReprint && <span className="ml-2 font-semibold text-danger">· QR-Codes neu drucken</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
