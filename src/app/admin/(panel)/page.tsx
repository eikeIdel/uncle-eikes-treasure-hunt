import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listHints, listHunts } from "@/lib/hunts";
import { getDict } from "@/i18n/server";
import { getInviteCode, inviteLink } from "@/lib/invites";
import { baseUrl } from "@/lib/qr";
import InviteBox from "./InviteBox";
import AccountBox from "./AccountBox";
import { createHuntAction } from "../actions";

export default async function AdminHome() {
  const user = await requireUser();
  const hunts = listHunts(user.id);
  const t = await getDict();
  const code = getInviteCode(user.id);
  const invite = code ? inviteLink(await baseUrl(), code) : null;

  return (
    <div className="grid gap-6">
      <h1 className="font-title text-4xl font-bold leading-none">{t.admin.yourHunts}</h1>

      <form action={createHuntAction} className="paper flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <label className="grid flex-1 gap-1 text-sm font-semibold">
          {t.admin.newHunt}
          <input className="field" name="title" placeholder={t.admin.newHuntPlaceholder} maxLength={120} />
        </label>
        <button className="btn btn-primary">{t.admin.create}</button>
      </form>

      {hunts.length === 0 ? (
        <p className="text-muted">{t.admin.noHunts}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {hunts.map((h) => {
            const count = listHints(h.id).length;
            return (
              <li key={h.id}>
                <Link href={`/admin/hunts/${h.id}`} className="paper block p-4 transition hover:-rotate-[0.4deg]">
                  <span className="font-title text-2xl font-bold leading-tight">{h.title}</span>
                  <span className="mt-1 block text-sm text-muted">
                    {t.admin.hintCount(count)}
                    {h.needsReprint && <span className="ml-2 font-semibold text-danger">· {t.admin.reprint}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <InviteBox link={invite} />

      <AccountBox email={user.email} />
    </div>
  );
}
