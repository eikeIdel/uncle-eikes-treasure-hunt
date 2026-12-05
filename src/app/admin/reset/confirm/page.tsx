import Link from "next/link";
import type { Metadata } from "next";
import { resetTokenValid } from "@/lib/reset";
import { getDict } from "@/i18n/server";
import NewPasswordForm from "./NewPasswordForm";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDict();
  return { title: `${t.reset.newTitle} · ${t.appTitle}`, robots: { index: false } };
}

export default async function ResetConfirmPage({ searchParams }: PageProps<"/admin/reset/confirm">) {
  const t = await getDict();
  const { token } = await searchParams;
  const value = typeof token === "string" ? token : "";

  return (
    <main className="mx-auto grid min-h-dvh max-w-sm place-items-center px-4 py-10">
      <div className="paper grid w-full gap-4 p-7">
        <h1 className="m-0 font-title text-4xl font-bold leading-none">{t.reset.newTitle}</h1>
        {resetTokenValid(value) ? (
          <NewPasswordForm token={value} />
        ) : (
          <>
            <p role="alert" className="m-0 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {t.reset.invalid}
            </p>
            <Link href="/admin/reset" className="btn btn-ghost justify-self-start">
              {t.reset.requestNew}
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
