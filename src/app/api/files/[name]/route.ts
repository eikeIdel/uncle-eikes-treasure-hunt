import fs from "node:fs/promises";
import type { NextRequest } from "next/server";
import { MIME, safeUploadPath } from "@/lib/files";

// Bilder haben zufällige, nicht erratbare Namen und ändern sich nie (neue Datei = neuer Name).
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/files/[name]">) {
  const { name } = await ctx.params;
  const p = safeUploadPath(name);
  if (!p) return new Response("Nicht gefunden", { status: 404 });
  try {
    const data = await fs.readFile(p);
    const ext = name.split(".").pop()!;
    return new Response(new Uint8Array(data), {
      headers: {
        "content-type": MIME[ext] ?? "application/octet-stream",
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
        // SVGs nie als Dokument mit Skripten ausführen
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:",
      },
    });
  } catch {
    return new Response("Nicht gefunden", { status: 404 });
  }
}
