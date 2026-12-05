import type { Metadata } from "next";
import { getDict } from "@/i18n/server";
import HintClient from "./HintClient";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDict();
  return { title: `${t.play.hintPageTitle} · ${t.appTitle}`, robots: { index: false } };
}

export default async function HintPage({ params }: PageProps<"/h/[token]">) {
  const { token } = await params;
  return <HintClient token={token} />;
}
