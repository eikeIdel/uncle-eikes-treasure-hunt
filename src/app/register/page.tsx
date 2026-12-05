import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import { mailAvailable } from "@/lib/mail";
import { inviterFor } from "@/lib/invites";
import LangSwitch from "@/components/LangSwitch";
import { getDict } from "@/i18n/server";
import RegisterForm from "./RegisterForm";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDict();
  return { title: `${t.register.title} · ${t.appTitle}` };
}

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  if (await currentUser()) redirect("/admin");
  const t = await getDict();
  const { invite } = await searchParams;
  const code = typeof invite === "string" ? invite : "";
  const inviteValid = inviterFor(code) !== null;
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm place-items-center px-4 py-10">
      <div className="grid w-full gap-4">
        <div className="paper w-full p-7">
          <h1 className="font-title text-4xl font-bold leading-none">{t.register.title}</h1>
          <p className="mt-2 text-sm text-muted">{t.register.intro}</p>
          {!inviteValid ? (
            <p role="alert" className="mt-6 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {code ? t.register.inviteInvalid : t.register.inviteOnly}
            </p>
          ) : mailAvailable() ? (
            <RegisterForm invite={code} />
          ) : (
            <p role="alert" className="mt-6 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {t.register.disabled}
            </p>
          )}
          <p className="mt-5 mb-0 text-sm text-muted">
            {t.auth.haveAccount}{" "}
            <Link href="/admin/login" className="font-semibold text-accent underline underline-offset-4">
              {t.auth.loginLink}
            </Link>
          </p>
        </div>
        <LangSwitch className="justify-self-center" />
      </div>
    </main>
  );
}
