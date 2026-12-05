import type { NextRequest } from "next/server";
import { authed, fail, uploadErrorMessage } from "@/lib/api";
import { getOwnedBlock, updateBlock } from "@/lib/hunts";
import { deleteUpload, saveUpload } from "@/lib/files";

async function owned(ctx: RouteContext<"/api/blocks/[id]/map">) {
  const a = await authed();
  if ("response" in a) return a;
  const { id } = await ctx.params;
  const block = getOwnedBlock(a.user.id, Number(id));
  if (!block || block.type !== "map") return { response: fail(a.t.api.notAllowed, 403) };
  return { block, t: a.t };
}

/** Erwartet multipart: `png` (Anzeige für Spielende) und `data` (JSON aller Ebenen, bleibt editierbar). */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/blocks/[id]/map">) {
  const o = await owned(ctx);
  if ("response" in o) return o.response;
  const { block, t } = o;
  const form = await req.formData();
  const png = form.get("png");
  const data = String(form.get("data") ?? "");
  if (!(png instanceof File)) return fail(t.api.imageMissing, 400);
  if (data.length > 3_000_000) return fail(t.api.mapDataTooLarge, 400);
  try {
    JSON.parse(data);
  } catch {
    return fail(t.api.mapDataInvalid, 400);
  }
  try {
    const mapPath = await saveUpload(png, ["png", "webp", "jpg"]);
    if (block.mapPath) deleteUpload(block.mapPath);
    updateBlock(block.id, { mapPath, mapData: data });
    return Response.json({ mapPath });
  } catch (e) {
    return fail(uploadErrorMessage(e, t), 400);
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/blocks/[id]/map">) {
  const o = await owned(ctx);
  if ("response" in o) return o.response;
  const { block } = o;
  if (block.mapPath) deleteUpload(block.mapPath);
  updateBlock(block.id, { mapPath: null, mapData: null });
  return Response.json({ ok: true });
}
