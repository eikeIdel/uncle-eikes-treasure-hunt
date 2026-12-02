import type { NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { getOwnedHint, updateHint } from "@/lib/hunts";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/hints/[id]">) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Nicht angemeldet" }, { status: 401 });
  const { id } = await ctx.params;
  const owned = getOwnedHint(user.id, Number(id));
  if (!owned) return Response.json({ error: "Nicht gefunden" }, { status: 404 });

  const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
  if (typeof body?.text !== "string") return Response.json({ error: "Text fehlt" }, { status: 400 });
  updateHint(owned.hint.id, { text: body.text.slice(0, 5000) });
  return Response.json({ ok: true });
}
