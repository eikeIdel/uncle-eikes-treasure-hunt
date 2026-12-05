import type { NextRequest } from "next/server";
import { blocksByHint, getHuntByPublicId, listHints, toPublicHint } from "@/lib/hunts";

/**
 * Übersicht der gefundenen Hinweise. Geliefert wird nur die lückenlose Kette
 * ab Hinweis 1: Wer Hinweis 3 vorzeigt, aber Hinweis 2 nicht, sieht ihn nicht.
 * Veraltete Tokens (nach Umsortieren) werden zurückgemeldet, damit der Client sie entfernt.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { publicId?: unknown; tokens?: unknown } | null;
  const hunt = typeof body?.publicId === "string" ? getHuntByPublicId(body.publicId) : undefined;
  if (!hunt) return Response.json({ error: "not-found" }, { status: 404 });
  const tokens = new Set(
    Array.isArray(body?.tokens) ? body.tokens.filter((t): t is string => typeof t === "string").slice(0, 500) : [],
  );

  const all = listHints(hunt.id);
  const chain = [];
  for (const h of all) {
    if (!tokens.has(h.token)) break;
    chain.push(h);
  }
  const blocks = blocksByHint(chain.map((h) => h.id));
  const found = chain.map((h) => toPublicHint(h, hunt, all.length, blocks.get(h.id)));
  const valid = new Set(all.map((h) => h.token));
  return Response.json({
    hunt: { publicId: hunt.publicId, title: hunt.title, total: all.length },
    hints: found,
    stale: [...tokens].filter((t) => !valid.has(t)),
  });
}
