import "server-only";
import { createHash } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import { db, sqlite, schema } from "@/db";
import { hashPassword } from "./password";
import { newSessionId } from "./tokens";
import { sendMail } from "./mail";
import type { Dict } from "@/i18n";

const { users, pendingSignups } = schema;
const VALID_MS = 24 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function userByEmail(email: string) {
  return db.select().from(users).where(eq(users.email, email)).get();
}

/**
 * Double-Opt-in, Schritt 1: Anmeldung vormerken und Bestätigungs-Mail schicken.
 * Gibt es die Adresse schon, geht stattdessen ein Hinweis an sie. Die Antwort an den
 * Browser ist in beiden Fällen gleich, damit niemand ausprobieren kann, wer ein Konto hat.
 */
export async function startSignup(emailRaw: string, password: string, invitedBy: number, base: string, t: Dict) {
  const email = normalizeEmail(emailRaw);
  const now = Date.now();
  db.delete(pendingSignups).where(lt(pendingSignups.expiresAt, now)).run();

  if (userByEmail(email)) {
    await sendMail(email, t.register.existsSubject, t.register.existsBody(`${base}/admin/login`));
    return;
  }

  const token = newSessionId();
  sqlite.transaction(() => {
    // Nur die jüngste Anmeldung je Adresse zählt.
    db.delete(pendingSignups).where(eq(pendingSignups.email, email)).run();
    db.insert(pendingSignups)
      .values({
        tokenHash: hashToken(token),
        email,
        passwordHash: hashPassword(password),
        consentedAt: now,
        expiresAt: now + VALID_MS,
        invitedBy,
      })
      .run();
  })();
  await sendMail(email, t.register.mailSubject, t.register.mailBody(`${base}/register/confirm?token=${encodeURIComponent(token)}`));
}

export function pendingSignupValid(token: string): boolean {
  const row = db.select().from(pendingSignups).where(eq(pendingSignups.tokenHash, hashToken(token))).get();
  return !!row && row.expiresAt > Date.now();
}

/** Double-Opt-in, Schritt 2: Konto anlegen. Gibt die neue Nutzer-ID zurück oder null. */
export function confirmSignup(token: string): number | null {
  return sqlite.transaction(() => {
    const row = db.select().from(pendingSignups).where(eq(pendingSignups.tokenHash, hashToken(token))).get();
    if (!row || row.expiresAt < Date.now()) return null;
    db.delete(pendingSignups).where(eq(pendingSignups.email, row.email)).run();
    const existing = userByEmail(row.email);
    if (existing) return existing.id;
    return db
      .insert(users)
      .values({
        email: row.email,
        passwordHash: row.passwordHash,
        createdAt: Date.now(),
        consentedAt: row.consentedAt,
        invitedBy: row.invitedBy,
      })
      .returning({ id: users.id })
      .get().id;
  })();
}
