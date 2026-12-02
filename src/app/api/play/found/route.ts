import type { NextRequest } from "next/server";
import { getHuntByPublicId, listHints, toPublicHint } from "@/lib/hunts";

/**
 * Übersicht der gefundenen Hinweise. Geliefert wird nur die lückenlose Kette
 * ab Hinweis 1: Wer Hinweis 3 vorzeigt, aber Hinweis 2 nicht, sieht ihn nicht.
 * Veraltete Tokens (nach Umsortieren) werden zurückgemeldet, damit der Client sie entfernt.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { publicId?: unknown; tokens?: unknown } | null;
  const hunt = typeof body?.publicId === "string" ? getHuntByPublicId(body.publicId) : undefined;
  if (!hunt) return Response.json({ error: "Schnitzeljagd nicht gefunden" }, { status: 404 });
  const tokens = new Set(
    Array.isArray(body?.tokens) ? body.tokens.filter((t): t is string => typeof t === "string").slice(0, 500) : [],
  );

  const all = listHints(hunt.id);
  const found = [];
  for (const h of all) {
    if (!tokens.has(h.token)) break;
    found.push(toPublicHint(h, hunt, all.length));
  }
  const valid = new Set(all.map((h) => h.token));
  return Response.json({
    hunt: { publicId: hunt.publicId, title: hunt.title, total: all.length },
    hints: found,
    stale: [...tokens].filter((t) => !valid.has(t)),
  });
}
