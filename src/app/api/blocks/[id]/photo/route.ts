import type { NextRequest } from "next/server";
import { authed, fail, uploadErrorMessage } from "@/lib/api";
import { getOwnedBlock, updateBlock } from "@/lib/hunts";
import { deleteUpload, saveUpload } from "@/lib/files";

async function owned(ctx: RouteContext<"/api/blocks/[id]/photo">) {
  const a = await authed();
  if ("response" in a) return a;
  const { id } = await ctx.params;
  const block = getOwnedBlock(a.user.id, Number(id));
  if (!block || block.type !== "image") return { response: fail(a.t.api.notAllowed, 403) };
  return { block, t: a.t };
}

/**
 * Erwartet multipart: `filtered` (Ergebnis des Skizzen-Filters), optional
 * `original` (nur bei neuem Foto) und `settings` (JSON der Regler).
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/blocks/[id]/photo">) {
  const o = await owned(ctx);
  if ("response" in o) return o.response;
  const { block, t } = o;
  const form = await req.formData();
  const filtered = form.get("filtered");
  const original = form.get("original");
  const settings = String(form.get("settings") ?? "{}");
  if (!(filtered instanceof File)) return fail(t.api.imageMissing, 400);
  try {
    JSON.parse(settings);
  } catch {
    return fail(t.api.settingsInvalid, 400);
  }

  try {
    const photoPath = await saveUpload(filtered);
    let photoOriginalPath = block.photoOriginalPath;
    if (original instanceof File) {
      photoOriginalPath = await saveUpload(original);
      if (block.photoOriginalPath) deleteUpload(block.photoOriginalPath);
    }
    if (!photoOriginalPath) {
      deleteUpload(photoPath);
      return fail(t.api.originalMissing, 400);
    }
    if (block.photoPath) deleteUpload(block.photoPath);
    updateBlock(block.id, { photoPath, photoOriginalPath, filterSettings: settings.slice(0, 2000) });
    return Response.json({ photoPath, photoOriginalPath });
  } catch (e) {
    return fail(uploadErrorMessage(e, t), 400);
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/blocks/[id]/photo">) {
  const o = await owned(ctx);
  if ("response" in o) return o.response;
  const { block } = o;
  if (block.photoPath) deleteUpload(block.photoPath);
  if (block.photoOriginalPath) deleteUpload(block.photoOriginalPath);
  updateBlock(block.id, { photoPath: null, photoOriginalPath: null, filterSettings: null });
  return Response.json({ ok: true });
}
