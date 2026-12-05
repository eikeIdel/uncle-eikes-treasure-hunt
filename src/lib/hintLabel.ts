import type { Dict } from "@/i18n";

/** Beschriftung eines Hinweises, z. B. auf dem QR-Kärtchen: eigener Titel, sonst Start / Hinweis n / Ende. */
export function hintLabel(hint: { position: number; title: string | null }, total: number, t: Dict): string {
  if (hint.title?.trim()) return hint.title.trim();
  if (hint.position === 1) return t.qr.start;
  if (hint.position === total) return t.qr.end;
  return t.qr.codeFor(hint.position);
}
