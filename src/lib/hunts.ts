import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db, sqlite, schema } from "@/db";
import type { Hint, Hunt } from "@/db/schema";
import { newPublicId, newToken } from "./tokens";
import { deleteUpload } from "./files";

const { hunts, hints } = schema;

export function listHunts(ownerId: number) {
  return db.select().from(hunts).where(eq(hunts.ownerId, ownerId)).orderBy(asc(hunts.createdAt)).all();
}

export function getHunt(ownerId: number, huntId: number): Hunt | undefined {
  return db
    .select()
    .from(hunts)
    .where(and(eq(hunts.id, huntId), eq(hunts.ownerId, ownerId)))
    .get();
}

export function createHunt(ownerId: number, title: string): Hunt {
  return db
    .insert(hunts)
    .values({ ownerId, title: title.trim() || "Neue Schnitzeljagd", publicId: newPublicId(), createdAt: Date.now() })
    .returning()
    .get();
}

export function renameHunt(huntId: number, title: string) {
  db.update(hunts).set({ title: title.trim() || "Schnitzeljagd" }).where(eq(hunts.id, huntId)).run();
}

export function deleteHunt(huntId: number) {
  for (const h of listHints(huntId)) removeHintFiles(h);
  db.delete(hunts).where(eq(hunts.id, huntId)).run();
}

export function setNeedsReprint(huntId: number, value: boolean) {
  db.update(hunts).set({ needsReprint: value }).where(eq(hunts.id, huntId)).run();
}

export function listHints(huntId: number): Hint[] {
  return db.select().from(hints).where(eq(hints.huntId, huntId)).orderBy(asc(hints.position)).all();
}

/** Hinweis nur liefern, wenn er zu einer Jagd dieses Nutzers gehört. */
export function getOwnedHint(ownerId: number, hintId: number): { hint: Hint; hunt: Hunt } | undefined {
  const row = db
    .select({ hint: hints, hunt: hunts })
    .from(hints)
    .innerJoin(hunts, eq(hunts.id, hints.huntId))
    .where(and(eq(hints.id, hintId), eq(hunts.ownerId, ownerId)))
    .get();
  return row ?? undefined;
}

/** Setzt `is_last` passend zur aktuellen letzten Position. */
function refreshLast(huntId: number) {
  const all = listHints(huntId);
  const lastId = all.at(-1)?.id;
  for (const h of all) {
    const shouldBe = h.id === lastId;
    if (h.isLast !== shouldBe) db.update(hints).set({ isLast: shouldBe }).where(eq(hints.id, h.id)).run();
  }
}

export function createHint(huntId: number): Hint {
  return sqlite.transaction(() => {
    const count = listHints(huntId).length;
    const hint = db
      .insert(hints)
      .values({ huntId, position: count + 1, token: newToken(), text: "" })
      .returning()
      .get();
    refreshLast(huntId);
    // Ein neuer Code muss an den Ort des bisher letzten Hinweises.
    if (count > 0) setNeedsReprint(huntId, true);
    return { ...hint, isLast: true };
  })();
}

export function updateHint(
  hintId: number,
  data: Partial<Pick<Hint, "text" | "photoPath" | "photoOriginalPath" | "filterSettings" | "mapPath" | "mapData">>,
) {
  db.update(hints).set(data).where(eq(hints.id, hintId)).run();
}

/**
 * Neue Reihenfolge übernehmen. Jeder Hinweis, dessen Position sich ändert,
 * bekommt einen neuen Token: Schon gedruckte Codes werden dadurch ungültig
 * und können nicht mehr verwechselt werden.
 * Gibt zurück, wie viele Hinweise verschoben wurden.
 */
export function reorderHints(huntId: number, orderedIds: number[]): number {
  return sqlite.transaction(() => {
    const current = listHints(huntId);
    const known = new Set(current.map((h) => h.id));
    if (orderedIds.length !== current.length || !orderedIds.every((id) => known.has(id))) {
      throw new Error("Reihenfolge passt nicht zu den Hinweisen dieser Jagd.");
    }
    const byId = new Map(current.map((h) => [h.id, h]));
    let moved = 0;
    // Erst auf negative Positionen ausweichen, damit nichts kollidiert.
    orderedIds.forEach((id, i) => db.update(hints).set({ position: -(i + 1) }).where(eq(hints.id, id)).run());
    orderedIds.forEach((id, i) => {
      const before = byId.get(id)!;
      const position = i + 1;
      if (before.position !== position) {
        moved++;
        db.update(hints).set({ position, token: newToken() }).where(eq(hints.id, id)).run();
      } else {
        db.update(hints).set({ position }).where(eq(hints.id, id)).run();
      }
    });
    refreshLast(huntId);
    if (moved > 0) setNeedsReprint(huntId, true);
    return moved;
  })();
}

export function deleteHint(huntId: number, hintId: number) {
  const target = listHints(huntId).find((h) => h.id === hintId);
  if (!target) return;
  removeHintFiles(target);
  sqlite.transaction(() => {
    db.delete(hints).where(eq(hints.id, hintId)).run();
    const rest = listHints(huntId).map((h) => h.id);
    // Nachrückende Hinweise bekommen neue Tokens (siehe reorderHints).
    if (rest.length) reorderHints(huntId, rest);
    else {
      refreshLast(huntId);
      setNeedsReprint(huntId, false);
    }
  })();
}

function removeHintFiles(h: Hint) {
  for (const f of [h.photoPath, h.photoOriginalPath, h.mapPath]) if (f) deleteUpload(f);
}

// ---------- Spielende ----------

export type PublicHint = {
  token: string;
  position: number;
  total: number;
  text: string;
  photoUrl: string | null;
  mapUrl: string | null;
  isLast: boolean;
  hunt: { publicId: string; title: string };
};

export function getHintByToken(token: string) {
  return db
    .select({ hint: hints, hunt: hunts })
    .from(hints)
    .innerJoin(hunts, eq(hunts.id, hints.huntId))
    .where(eq(hints.token, token))
    .get();
}

export function getHuntByPublicId(publicId: string) {
  return db.select().from(hunts).where(eq(hunts.publicId, publicId)).get();
}

export function toPublicHint(hint: Hint, hunt: Hunt, total: number): PublicHint {
  return {
    token: hint.token,
    position: hint.position,
    total,
    text: hint.text,
    photoUrl: hint.photoPath ? `/api/files/${hint.photoPath}` : null,
    mapUrl: hint.mapPath ? `/api/files/${hint.mapPath}` : null,
    isLast: hint.isLast,
    hunt: { publicId: hunt.publicId, title: hunt.title },
  };
}

/**
 * Reihenfolge-Prüfung auf dem Server: Hinweis k darf nur sehen, wer den Token
 * von Hinweis k−1 vorweisen kann. Hinweis 1 ist immer frei (Start-Code).
 */
export function mayOpen(huntId: number, position: number, foundTokens: string[]): boolean {
  if (position <= 1) return true;
  const prev = db
    .select({ token: hints.token })
    .from(hints)
    .where(and(eq(hints.huntId, huntId), eq(hints.position, position - 1)))
    .get();
  return !!prev && foundTokens.includes(prev.token);
}
