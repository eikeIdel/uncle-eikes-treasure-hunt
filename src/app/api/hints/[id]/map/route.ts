import type { NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { getOwnedHint, updateHint } from "@/lib/hunts";
import { deleteUpload, saveUpload } from "@/lib/files";

async function owned(ctx: RouteContext<"/api/hints/[id]/map">) {
  const user = await currentUser();
  if (!user) return null;
  const { id } = await ctx.params;
  return getOwnedHint(user.id, Number(id)) ?? null;
}

/** Erwartet multipart: `png` (Anzeige für Spielende) und `data` (JSON aller Ebenen, bleibt editierbar). */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/hints/[id]/map">) {
  const o = await owned(ctx);
  if (!o) return Response.json({ error: "Nicht erlaubt" }, { status: 403 });
  const form = await req.formData();
  const png = form.get("png");
  const data = String(form.get("data") ?? "");
  if (!(png instanceof File)) return Response.json({ error: "Bild fehlt" }, { status: 400 });
  if (data.length > 3_000_000) return Response.json({ error: "Karten-Daten zu groß" }, { status: 400 });
  try {
    JSON.parse(data);
  } catch {
    return Response.json({ error: "Karten-Daten ungültig" }, { status: 400 });
  }
  try {
    const mapPath = await saveUpload(png, ["png", "webp", "jpg"]);
    if (o.hint.mapPath) deleteUpload(o.hint.mapPath);
    updateHint(o.hint.id, { mapPath, mapData: data });
    return Response.json({ mapPath });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/hints/[id]/map">) {
  const o = await owned(ctx);
  if (!o) return Response.json({ error: "Nicht erlaubt" }, { status: 403 });
  if (o.hint.mapPath) deleteUpload(o.hint.mapPath);
  updateHint(o.hint.id, { mapPath: null, mapData: null });
  return Response.json({ ok: true });
}
