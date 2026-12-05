import Link from "next/link";
import { requireUser } from "@/lib/auth";
import LangSwitch from "@/components/LangSwitch";
import { getDict } from "@/i18n/server";
import { logoutAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireUser();
  const t = await getDict();
  return (
    <div className="min-h-dvh">
      <header className="no-print border-b border-line bg-panel">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/admin" className="font-title text-2xl font-bold leading-none">
            {t.appTitle}
          </Link>
          <div className="flex items-center gap-3">
            <LangSwitch />
            <form action={logoutAction} className="flex items-center gap-3">
              <span className="hidden text-sm text-muted md:inline">{user.email}</span>
              <button className="btn btn-ghost">{t.auth.logout}</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">{children}</main>
    </div>
  );
}
