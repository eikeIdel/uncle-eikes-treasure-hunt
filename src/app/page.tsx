import Link from "next/link";
import ScanButton from "@/components/ScanButton";
import ContinueLink from "@/components/ContinueLink";
import LangSwitch from "@/components/LangSwitch";
import { getDict } from "@/i18n/server";

export default async function Home() {
  const t = await getDict();
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center gap-8 px-4 py-10 text-center">
      <div className="paper grid gap-4 p-8">
        <h1 className="m-0 font-title text-6xl font-bold leading-none">{t.appTitle}</h1>
        <p className="m-0 font-hand text-2xl leading-snug">{t.home.tagline}</p>
        <div className="grid place-items-center pt-2">
          <ScanButton label={t.home.start} />
        </div>
        <ContinueLink />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Link href="/admin" className="text-sm text-muted underline-offset-4 hover:underline">
          {t.home.adminLink}
        </Link>
        <LangSwitch />
      </div>
    </main>
  );
}
