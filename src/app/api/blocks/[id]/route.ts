import type { NextRequest } from "next/server";
import { authed, fail } from "@/lib/api";
import { deleteBlock, getOwnedBlock, updateBlock } from "@/lib/hunts";

/** Text eines Text-Details speichern: `{ text }`. */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/blocks/[id]">) {
  const a = await authed();
  if ("response" in a) return a.response;
  const { id } = await ctx.params;
  const block = getOwnedBlock(a.user.id, Number(id));
  if (!block) return fail(a.t.api.notFound, 404);

  const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
  if (block.type !== "text" || typeof body?.text !== "string") return fail(a.t.api.badRequest, 400);
  updateBlock(block.id, { text: body.text.slice(0, 5000) });
  return Response.json({ ok: true });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/blocks/[id]">) {
  const a = await authed();
  if ("response" in a) return a.response;
  const { id } = await ctx.params;
  const block = getOwnedBlock(a.user.id, Number(id));
  if (!block) return fail(a.t.api.notFound, 404);
  deleteBlock(block);
  return Response.json({ ok: true });
}
