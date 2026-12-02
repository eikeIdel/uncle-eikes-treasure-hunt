import "server-only";
import fs from "node:fs";
import path from "node:path";
import { UPLOAD_DIR } from "./paths";
import { newFileId } from "./tokens";

export const MIME: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  svg: "image/svg+xml",
};

const MAX_BYTES = 15 * 1024 * 1024;

/** Speichert ein hochgeladenes Bild unter zufälligem Namen und gibt den Dateinamen zurück. */
export async function saveUpload(file: File, allowed: string[] = ["jpg", "png", "webp"]): Promise<string> {
  const ext = Object.entries(MIME).find(([, m]) => m === file.type)?.[0];
  if (!ext || !allowed.includes(ext)) throw new Error(`Dateityp nicht erlaubt: ${file.type || "unbekannt"}`);
  if (file.size > MAX_BYTES) throw new Error("Datei ist zu groß (max. 15 MB).");
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const name = `${newFileId()}.${ext}`;
  fs.writeFileSync(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
  return name;
}

/** Nur einfache Dateinamen ohne Pfadanteile zulassen. */
export function safeUploadPath(name: string): string | null {
  if (!/^[A-Za-z0-9_-]+\.(jpg|png|webp|svg)$/.test(name)) return null;
  return path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, name);
}

export function deleteUpload(name: string) {
  const p = safeUploadPath(name);
  if (p) fs.rm(p, { force: true }, () => {});
}
