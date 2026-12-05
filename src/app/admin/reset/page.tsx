import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import LangSwitch from "@/components/LangSwitch";
import { getDict } from "@/i18n/server";
import ResetRequestForm from "./ResetRequestForm";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDict();
  return { title: `${t.reset.title} · ${t.appTitle}`, robots: { index: false } };
}

export default async function ResetPage() {
  if (await currentUser()) redirect("/admin");
  const t = await getDict();
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm place-items-center px-4 py-10">
      <div className="grid w-full gap-4">
        <div className="paper w-full p-7">
          <h1 className="font-title text-4xl font-bold leading-none">{t.reset.title}</h1>
          <p className="mt-2 text-sm text-muted">{t.reset.intro}</p>
          <ResetRequestForm />
          <p className="mt-5 mb-0 text-sm">
            <Link href="/admin/login" className="text-accent underline underline-offset-4">
              {t.reset.backToLogin}
            </Link>
          </p>
        </div>
        <LangSwitch className="justify-self-center" />
      </div>
    </main>
  );
}
