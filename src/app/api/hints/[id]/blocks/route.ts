import type { NextRequest } from "next/server";
import { BLOCK_TYPES, type BlockType } from "@/db/schema";
import { authed, fail } from "@/lib/api";
import { createBlock, getOwnedHint, reorderBlocks } from "@/lib/hunts";

/** Neues Detail anlegen: `{ type: "text" | "image" | "map" }`. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/hints/[id]/blocks">) {
  const a = await authed();
  if ("response" in a) return a.response;
  const { id } = await ctx.params;
  const owned = getOwnedHint(a.user.id, Number(id));
  if (!owned) return fail(a.t.api.notFound, 404);

  const body = (await req.json().catch(() => null)) as { type?: unknown } | null;
  if (!BLOCK_TYPES.includes(body?.type as BlockType)) return fail(a.t.api.badRequest, 400);
  const block = createBlock(owned.hint.id, body!.type as BlockType);
  return Response.json({ block });
}

/** Reihenfolge der Details: `{ order: [blockId, …] }`. */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/hints/[id]/blocks">) {
  const a = await authed();
  if ("response" in a) return a.response;
  const { id } = await ctx.params;
  const owned = getOwnedHint(a.user.id, Number(id));
  if (!owned) return fail(a.t.api.notFound, 404);

  const body = (await req.json().catch(() => null)) as { order?: unknown } | null;
  const order = Array.isArray(body?.order) ? body.order.map(Number) : null;
  if (!order || order.some((n) => !Number.isInteger(n))) return fail(a.t.api.orderInvalid, 400);
  try {
    reorderBlocks(owned.hint.id, order);
    return Response.json({ ok: true });
  } catch {
    return fail(a.t.api.orderInvalid, 409);
  }
}
