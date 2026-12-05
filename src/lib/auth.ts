import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { newSessionId } from "./tokens";
import { verifyPassword } from "./password";

const COOKIE = "th_session";
const MAX_AGE_S = 60 * 60 * 24 * 30; // 30 Tage

export type SessionUser = { id: number; email: string };

const secureCookie =
  process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false";

export async function login(email: string, password: string): Promise<boolean> {
  const user = db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, email.trim().toLowerCase()))
    .get();
  if (!user || !verifyPassword(password, user.passwordHash)) return false;
  await startSession(user.id);
  return true;
}

/** Sitzung anlegen und Cookie setzen, z. B. nach Login oder bestätigter Registrierung. */
export async function startSession(userId: number) {
  const id = newSessionId();
  const now = Date.now();
  db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, now)).run();
  db.insert(schema.sessions).values({ id, userId, expiresAt: now + MAX_AGE_S * 1000 }).run();

  (await cookies()).set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie,
    path: "/",
    maxAge: MAX_AGE_S,
  });
}

export async function logout() {
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value;
  if (id) db.delete(schema.sessions).where(eq(schema.sessions.id, id)).run();
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<SessionUser | null> {
  const id = (await cookies()).get(COOKIE)?.value;
  if (!id) return null;
  const row = db
    .select({ id: schema.users.id, email: schema.users.email, expiresAt: schema.sessions.expiresAt })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(eq(schema.sessions.id, id))
    .get();
  if (!row || row.expiresAt < Date.now()) return null;
  return { id: row.id, email: row.email };
}

/** Für Seiten: leitet ohne Login zur Anmeldung um. */
export async function requireUser(): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect("/admin/login");
  return user;
}
