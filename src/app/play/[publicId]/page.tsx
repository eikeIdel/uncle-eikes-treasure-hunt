import type { Metadata } from "next";
import { getDict } from "@/i18n/server";
import OverviewClient from "./OverviewClient";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDict();
  return { title: `${t.play.overviewPageTitle} · ${t.appTitle}`, robots: { index: false } };
}

export default async function PlayPage({ params }: PageProps<"/play/[publicId]">) {
  const { publicId } = await params;
  return <OverviewClient publicId={publicId} />;
}
