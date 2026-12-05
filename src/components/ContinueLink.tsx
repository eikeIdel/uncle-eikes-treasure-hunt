"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useT } from "@/i18n/client";
import { lastHuntId } from "@/lib/progress";

const subscribe = () => () => {};

export default function ContinueLink() {
  const t = useT();
  const huntId = useSyncExternalStore(subscribe, lastHuntId, () => null);
  if (!huntId) return null;
  return (
    <Link href={`/play/${huntId}`} className="font-hand text-xl text-accent underline underline-offset-4">
      {t.home.continue}
    </Link>
  );
}
