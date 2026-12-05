import type { NextRequest } from "next/server";
import { authed, fail } from "@/lib/api";
import { getHunt, reorderHints } from "@/lib/hunts";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/hunts/[id]/reorder">) {
  const a = await authed();
  if ("response" in a) return a.response;
  const { id } = await ctx.params;
  const hunt = getHunt(a.user.id, Number(id));
  if (!hunt) return fail(a.t.api.notFound, 404);

  const body = (await req.json().catch(() => null)) as { order?: unknown } | null;
  const order = Array.isArray(body?.order) ? body.order.map(Number) : null;
  if (!order || order.some((n) => !Number.isInteger(n))) {
    return fail(a.t.api.orderInvalid, 400);
  }
  try {
    const moved = reorderHints(hunt.id, order);
    return Response.json({ moved });
  } catch {
    return fail(a.t.api.orderMismatch, 409);
  }
}
