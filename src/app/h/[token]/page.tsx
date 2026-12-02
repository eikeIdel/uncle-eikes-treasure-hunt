import type { Metadata } from "next";
import HintClient from "./HintClient";

export const metadata: Metadata = { title: "Hinweis · Uncle Eikes Schatzsuche", robots: { index: false } };

export default async function HintPage({ params }: PageProps<"/h/[token]">) {
  const { token } = await params;
  return <HintClient token={token} />;
}
