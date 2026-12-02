import type { NextRequest } from "next/server";
import { getHintByToken, listHints, mayOpen, toPublicHint } from "@/lib/hunts";

function tokensFrom(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((t): t is string => typeof t === "string").slice(0, 500) : [];
}

/** Hinweis per Token öffnen. Der Server prüft die Reihenfolge anhand der mitgeschickten, schon gefundenen Tokens. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { token?: unknown; found?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  const row = token ? getHintByToken(token) : undefined;
  if (!row) {
    return Response.json(
      { error: "unknown", message: "Diesen Code kenne ich nicht. Vielleicht wurde er nach einer Änderung neu gedruckt?" },
      { status: 404 },
    );
  }
  const { hint, hunt } = row;
  if (!mayOpen(hunt.id, hint.position, tokensFrom(body?.found))) {
    return Response.json(
      {
        error: "not-yet",
        message: "Du bist noch nicht soweit. Erfülle erst deinen anderen Quest.",
        hunt: { publicId: hunt.publicId, title: hunt.title },
      },
      { status: 403 },
    );
  }
  const total = listHints(hunt.id).length;
  return Response.json({ hint: toPublicHint(hint, hunt, total) });
}
