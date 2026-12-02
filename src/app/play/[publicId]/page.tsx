import type { Metadata } from "next";
import OverviewClient from "./OverviewClient";

export const metadata: Metadata = { title: "Deine Funde · Uncle Eikes Schatzsuche", robots: { index: false } };

export default async function PlayPage({ params }: PageProps<"/play/[publicId]">) {
  const { publicId } = await params;
  return <OverviewClient publicId={publicId} />;
}
