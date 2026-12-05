import "server-only";
import { currentUser, type SessionUser } from "./auth";
import { getDict } from "@/i18n/server";
import { UploadError } from "./files";
import type { Dict } from "@/i18n";

/** Fehlerantwort mit übersetzter Meldung. */
export function fail(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

/** Angemeldeten Nutzer und Texte holen. Ohne Login gibt es gleich die passende Antwort. */
export async function authed(): Promise<{ user: SessionUser; t: Dict } | { response: Response }> {
  const t = await getDict();
  const user = await currentUser();
  if (!user) return { response: fail(t.api.notLoggedIn, 401) };
  return { user, t };
}

export function uploadErrorMessage(e: unknown, t: Dict): string {
  if (e instanceof UploadError) return e.code === "size" ? t.api.fileSize : t.api.fileType(e.detail);
  return t.common.somethingWrong;
}
