import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import LangSwitch from "@/components/LangSwitch";
import { getDict } from "@/i18n/server";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  if (await currentUser()) redirect("/admin");
  const t = await getDict();
  const { deleted } = await searchParams;
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm place-items-center px-4 py-10">
      <div className="grid w-full gap-4">
        <div className="paper w-full p-7">
          <h1 className="font-title text-4xl font-bold leading-none">{t.auth.loginTitle}</h1>
          {deleted && (
            <p role="status" className="mt-4 rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok">
              {t.account.deleted}
            </p>
          )}
          <p className="mt-2 text-sm text-muted">{t.auth.loginIntro}</p>
          <LoginForm />
          <p className="mt-3 mb-0 text-sm">
            <Link href="/admin/reset" className="text-accent underline underline-offset-4">
              {t.reset.forgot}
            </Link>
          </p>
          <p className="mt-5 mb-0 text-sm text-muted">{t.auth.inviteOnlyHint}</p>
        </div>
        <LangSwitch className="justify-self-center" />
      </div>
    </main>
  );
}
