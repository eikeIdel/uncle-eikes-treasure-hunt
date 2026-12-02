import Link from "next/link";
import ScanButton from "@/components/ScanButton";
import ContinueLink from "@/components/ContinueLink";

export default function Home() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center gap-8 px-4 py-10 text-center">
      <div className="paper grid gap-4 p-8">
        <h1 className="m-0 font-title text-6xl font-bold leading-none">Uncle Eikes Schatzsuche</h1>
        <p className="m-0 font-hand text-2xl leading-snug">
          Scanne deinen Start-Code. Jeder Hinweis führt dich zum nächsten Versteck.
        </p>
        <div className="grid place-items-center pt-2">
          <ScanButton label="Los geht's!" />
        </div>
        <ContinueLink />
      </div>
      <Link href="/admin" className="text-sm text-muted underline-offset-4 hover:underline">
        Für Schatzmeister: Verwaltung
      </Link>
    </main>
  );
}
