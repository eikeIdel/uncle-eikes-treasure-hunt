import Link from "next/link";
import type { Metadata } from "next";
import { pendingSignupValid } from "@/lib/signup";
import { getDict } from "@/i18n/server";
import { confirmSignupAction } from "../../admin/actions";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDict();
  return { title: `${t.register.confirmTitle} · ${t.appTitle}`, robots: { index: false } };
}

/**
 * Bestätigt wird erst per Knopfdruck, nicht schon beim Öffnen des Links:
 * Manche Mailprogramme rufen Links vorab automatisch auf.
 */
export default async function ConfirmPage({ searchParams }: PageProps<"/register/confirm">) {
  const t = await getDict();
  const { token } = await searchParams;
  const value = typeof token === "string" ? token : "";
  const valid = value !== "" && pendingSignupValid(value);

  return (
    <main className="mx-auto grid min-h-dvh max-w-sm place-items-center px-4 py-10">
      <div className="paper grid w-full gap-4 p-7">
        <h1 className="m-0 font-title text-4xl font-bold leading-none">{t.register.confirmTitle}</h1>
        {valid ? (
          <form action={confirmSignupAction} className="grid gap-4">
            <input type="hidden" name="token" value={value} />
            <p className="m-0 text-sm text-muted">{t.register.confirmText}</p>
            <button className="btn btn-primary">{t.register.confirmButton}</button>
          </form>
        ) : (
          <>
            <p role="alert" className="m-0 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {t.register.confirmInvalid}
            </p>
            <Link href="/register" className="btn btn-ghost justify-self-start">
              {t.register.title}
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
