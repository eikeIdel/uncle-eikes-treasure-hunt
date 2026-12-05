import dns from "node:dns/promises";
import net from "node:net";
import type { NextRequest } from "next/server";
import { authed, fail } from "@/lib/api";
import { MAX_BYTES, MIME } from "@/lib/files";

/**
 * Holt ein Bild von einer fremden Adresse. Nötig, wenn man ein Bild aus einem anderen
 * Browserfenster in den Editor zieht: Der Browser liefert dann oft nur die Adresse, und
 * fremde Server erlauben das Laden per Skript (CORS) meist nicht.
 * Nur für Angemeldete und nur zu öffentlichen Adressen, damit niemand darüber ins
 * interne Netz des Servers greifen kann.
 */
export async function POST(req: NextRequest) {
  const a = await authed();
  if ("response" in a) return a.response;
  const { t } = a;

  const body = (await req.json().catch(() => null)) as { url?: unknown } | null;
  let url: URL;
  try {
    url = new URL(String(body?.url ?? ""));
  } catch {
    return fail(t.api.urlNotAllowed, 400);
  }

  try {
    // Weiterleitungen selbst verfolgen, damit auch jedes Ziel geprüft wird.
    for (let hop = 0; hop < 4; hop++) {
      if (!(await isPublicHttpUrl(url))) return fail(t.api.urlNotAllowed, 400);
      const res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
        headers: { accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" },
      });
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        url = new URL(location, url);
        continue;
      }
      if (!res.ok || !res.body) return fail(t.api.fetchFailed, 502);

      const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      if (!type.startsWith("image/") || type === MIME.svg) return fail(t.api.fileType(type), 415);
      const data = await readLimited(res.body, MAX_BYTES);
      if (!data) return fail(t.api.fileSize, 413);
      return new Response(new Uint8Array(data), {
        headers: { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" },
      });
    }
    return fail(t.api.fetchFailed, 502);
  } catch {
    return fail(t.api.fetchFailed, 502);
  }
}

async function readLimited(stream: ReadableStream<Uint8Array>, max: number): Promise<Buffer | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks);
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

async function isPublicHttpUrl(url: URL): Promise<boolean> {
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map((a) => a.address);
  return addresses.length > 0 && addresses.every(isPublicIp);
}

function isPublicIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // Carrier-NAT
      (a === 169 && b === 254) || // Link-local, Cloud-Metadaten
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPublicIp(mapped[1]);
  return !(
    v6 === "::" ||
    v6 === "::1" ||
    v6.startsWith("fc") ||
    v6.startsWith("fd") || // Unique local
    /^fe[89ab]/.test(v6) || // Link-local
    v6.startsWith("ff") || // Multicast
    v6.startsWith("::ffff:") ||
    v6.startsWith("64:ff9b:")
  );
}
