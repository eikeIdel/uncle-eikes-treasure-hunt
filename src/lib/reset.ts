import "server-only";
import { createHash } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import { db, sqlite, schema } from "@/db";
import { hashPassword } from "./password";
import { newSessionId } from "./tokens";
import { sendMail } from "./mail";
import { normalizeEmail } from "./signup";
import type { Dict } from "@/i18n";

const { users, sessions, passwordResets } = schema;
const VALID_MS = 60 * 60 * 1000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Link zum Zurücksetzen schicken, falls es das Konto gibt. Ohne Konto passiert nichts;
 * die Seite antwortet in beiden Fällen gleich, damit niemand Adressen ausprobieren kann.
 */
export async function requestPasswordReset(emailRaw: string, base: string, t: Dict) {
  const now = Date.now();
  db.delete(passwordResets).where(lt(passwordResets.expiresAt, now)).run();
  const user = db.select({ id: users.id, email: users.email }).from(users).where(eq(users.email, normalizeEmail(emailRaw))).get();
  if (!user) return;

  const token = newSessionId();
  sqlite.transaction(() => {
    // Nur der jüngste Link zählt.
    db.delete(passwordResets).where(eq(passwordResets.userId, user.id)).run();
    db.insert(passwordResets).values({ tokenHash: hashToken(token), userId: user.id, expiresAt: now + VALID_MS }).run();
  })();
  await sendMail(user.email, t.reset.mailSubject, t.reset.mailBody(`${base}/admin/reset/confirm?token=${encodeURIComponent(token)}`));
}

export function resetTokenValid(token: string): boolean {
  if (!token) return false;
  const row = db.select().from(passwordResets).where(eq(passwordResets.tokenHash, hashToken(token))).get();
  return !!row && row.expiresAt > Date.now();
}

/** Neues Passwort setzen und alle bisherigen Anmeldungen beenden. Gibt die Nutzer-ID zurück oder null. */
export function completePasswordReset(token: string, password: string): number | null {
  return sqlite.transaction(() => {
    const row = db.select().from(passwordResets).where(eq(passwordResets.tokenHash, hashToken(token))).get();
    if (!row || row.expiresAt < Date.now()) return null;
    db.update(users).set({ passwordHash: hashPassword(password) }).where(eq(users.id, row.userId)).run();
    db.delete(passwordResets).where(eq(passwordResets.userId, row.userId)).run();
    db.delete(sessions).where(eq(sessions.userId, row.userId)).run();
    return row.userId;
  })();
}
