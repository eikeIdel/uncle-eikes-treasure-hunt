import type { NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { getOwnedHint, updateHint } from "@/lib/hunts";
import { deleteUpload, saveUpload } from "@/lib/files";

async function owned(ctx: RouteContext<"/api/hints/[id]/photo">) {
  const user = await currentUser();
  if (!user) return null;
  const { id } = await ctx.params;
  return getOwnedHint(user.id, Number(id)) ?? null;
}

/**
 * Erwartet multipart: `filtered` (Ergebnis des Skizzen-Filters), optional
 * `original` (nur bei neuem Foto) und `settings` (JSON der Regler).
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/hints/[id]/photo">) {
  const o = await owned(ctx);
  if (!o) return Response.json({ error: "Nicht erlaubt" }, { status: 403 });
  const form = await req.formData();
  const filtered = form.get("filtered");
  const original = form.get("original");
  const settings = String(form.get("settings") ?? "{}");
  if (!(filtered instanceof File)) return Response.json({ error: "Bild fehlt" }, { status: 400 });
  try {
    JSON.parse(settings);
  } catch {
    return Response.json({ error: "Einstellungen ungültig" }, { status: 400 });
  }

  try {
    const photoPath = await saveUpload(filtered);
    let photoOriginalPath = o.hint.photoOriginalPath;
    if (original instanceof File) {
      photoOriginalPath = await saveUpload(original);
      if (o.hint.photoOriginalPath) deleteUpload(o.hint.photoOriginalPath);
    }
    if (!photoOriginalPath) {
      deleteUpload(photoPath);
      return Response.json({ error: "Originalfoto fehlt" }, { status: 400 });
    }
    if (o.hint.photoPath) deleteUpload(o.hint.photoPath);
    updateHint(o.hint.id, { photoPath, photoOriginalPath, filterSettings: settings.slice(0, 2000) });
    return Response.json({ photoPath, photoOriginalPath });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/hints/[id]/photo">) {
  const o = await owned(ctx);
  if (!o) return Response.json({ error: "Nicht erlaubt" }, { status: 403 });
  if (o.hint.photoPath) deleteUpload(o.hint.photoPath);
  if (o.hint.photoOriginalPath) deleteUpload(o.hint.photoOriginalPath);
  updateHint(o.hint.id, { photoPath: null, photoOriginalPath: null, filterSettings: null });
  return Response.json({ ok: true });
}
