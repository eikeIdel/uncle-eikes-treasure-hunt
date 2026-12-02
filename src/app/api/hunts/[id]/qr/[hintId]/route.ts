import type { NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { getOwnedHint } from "@/lib/hunts";
import { baseUrl, hintUrl, qrPng } from "@/lib/qr";

/** QR-Code eines Hinweises als PNG zum Herunterladen. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/hunts/[id]/qr/[hintId]">) {
  const user = await currentUser();
  if (!user) return new Response("Nicht angemeldet", { status: 401 });
  const { id, hintId } = await ctx.params;
  const owned = getOwnedHint(user.id, Number(hintId));
  if (!owned || owned.hunt.id !== Number(id)) return new Response("Nicht gefunden", { status: 404 });
  const png = await qrPng(hintUrl(await baseUrl(), owned.hint.token));
  const name = owned.hint.position === 1 ? "start" : `hinweis-${owned.hint.position}`;
  return new Response(new Uint8Array(png), {
    headers: {
      "content-type": "image/png",
      "content-disposition": `attachment; filename="qr-${name}.png"`,
      "cache-control": "no-store",
    },
  });
}
