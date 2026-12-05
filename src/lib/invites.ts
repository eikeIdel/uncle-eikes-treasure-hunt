import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { newSessionId } from "./tokens";

const { users } = schema;

/** Einladungscode eines Kontos, oder null, solange noch keiner erzeugt wurde. */
export function getInviteCode(userId: number): string | null {
  return db.select({ code: users.inviteCode }).from(users).where(eq(users.id, userId)).get()?.code ?? null;
}

/** Erzeugt einen neuen Code. Ein vorhandener wird dadurch ungültig. */
export function regenerateInviteCode(userId: number): string {
  const code = newSessionId();
  db.update(users).set({ inviteCode: code }).where(eq(users.id, userId)).run();
  return code;
}

/** Wem gehört dieser Einladungscode? */
export function inviterFor(code: string): number | null {
  if (!code) return null;
  return db.select({ id: users.id }).from(users).where(eq(users.inviteCode, code)).get()?.id ?? null;
}

export function inviteLink(base: string, code: string) {
  return `${base}/register?invite=${encodeURIComponent(code)}`;
}

/** Vorhandenen Code liefern oder einen anlegen, z. B. für die Einladung am Ziel einer Schnitzeljagd. */
export function ensureInviteCode(userId: number): string {
  return getInviteCode(userId) ?? regenerateInviteCode(userId);
}
