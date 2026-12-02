import type { NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { getHunt, reorderHints } from "@/lib/hunts";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/hunts/[id]/reorder">) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Nicht angemeldet" }, { status: 401 });
  const { id } = await ctx.params;
  const hunt = getHunt(user.id, Number(id));
  if (!hunt) return Response.json({ error: "Nicht gefunden" }, { status: 404 });

  const body = (await req.json().catch(() => null)) as { order?: unknown } | null;
  const order = Array.isArray(body?.order) ? body.order.map(Number) : null;
  if (!order || order.some((n) => !Number.isInteger(n))) {
    return Response.json({ error: "Ungültige Reihenfolge" }, { status: 400 });
  }
  try {
    const moved = reorderHints(hunt.id, order);
    return Response.json({ moved });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 });
  }
}
