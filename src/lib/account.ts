import "server-only";
import { eq } from "drizzle-orm";
import { db, sqlite, schema } from "@/db";
import { verifyPassword } from "./password";
import { deleteHunt, listHunts } from "./hunts";

const { users } = schema;

export function checkPassword(userId: number, password: string): boolean {
  const user = db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId)).get();
  return !!user && verifyPassword(password, user.hash);
}

/**
 * Konto endgültig löschen: alle Schnitzeljagden samt Bildern, dann das Konto selbst.
 * Sitzungen fallen per Fremdschlüssel weg. Eingeladene Konten bleiben, verlieren nur den Verweis.
 */
export function deleteAccount(userId: number) {
  for (const hunt of listHunts(userId)) deleteHunt(hunt.id);
  sqlite.transaction(() => {
    db.update(users).set({ invitedBy: null }).where(eq(users.invitedBy, userId)).run();
    db.delete(users).where(eq(users.id, userId)).run();
  })();
}
