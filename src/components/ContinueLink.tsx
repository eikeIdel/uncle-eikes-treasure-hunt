"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { lastHuntId } from "@/lib/progress";

const subscribe = () => () => {};

export default function ContinueLink() {
  const huntId = useSyncExternalStore(subscribe, lastHuntId, () => null);
  if (!huntId) return null;
  return (
    <Link href={`/play/${huntId}`} className="font-hand text-xl text-accent underline underline-offset-4">
      Weiter mit deiner Schnitzeljagd →
    </Link>
  );
}
