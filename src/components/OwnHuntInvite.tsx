import Link from "next/link";
import { useT } from "@/i18n/client";

/** Nach dem Ziel: Einladung, selbst eine Schatzsuche zu bauen. */
export default function OwnHuntInvite({ href }: { href: string }) {
  const t = useT();
  return (
    <div className="grid gap-2 rounded-lg border border-dashed border-line px-4 py-4 text-center">
      <p className="m-0 font-title text-2xl font-bold leading-tight">{t.play.ownHuntTitle}</p>
      <p className="m-0 font-hand text-lg leading-snug">{t.play.ownHuntText}</p>
      <div className="pt-1">
        <Link href={href} className="btn btn-primary">
          {t.play.ownHuntCta}
        </Link>
      </div>
    </div>
  );
}
