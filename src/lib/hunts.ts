import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, sqlite, schema } from "@/db";
import type { BlockType, Hint, HintBlock, Hunt } from "@/db/schema";
import { newPublicId, newToken } from "./tokens";
import { deleteUpload } from "./files";
import { ensureInviteCode } from "./invites";

const { hunts, hints, hintBlocks } = schema;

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

export function createHunt(ownerId: number, title: string, fallbackTitle: string): Hunt {
  return db
    .insert(hunts)
    .values({ ownerId, title: title.trim() || fallbackTitle, publicId: newPublicId(), createdAt: Date.now() })
    .returning()
    .get();
}

export function renameHunt(huntId: number, title: string, fallbackTitle: string) {
  db.update(hunts).set({ title: title.trim() || fallbackTitle }).where(eq(hunts.id, huntId)).run();
}

export function deleteHunt(huntId: number) {
  for (const h of listHints(huntId)) removeHintFiles(h.id);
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
      .values({ huntId, position: count + 1, token: newToken() })
      .returning()
      .get();
    // Ein neuer Hinweis startet mit einem leeren Text-Detail, weitere kommen per „Detail hinzufügen“.
    db.insert(hintBlocks).values({ hintId: hint.id, position: 1, type: "text" }).run();
    refreshLast(huntId);
    // Ein neuer Code muss an den Ort des bisher letzten Hinweises.
    if (count > 0) setNeedsReprint(huntId, true);
    return { ...hint, isLast: true };
  })();
}

/** Optionaler Titel eines Hinweises; leer heißt „kein Titel“. */
export function setHintTitle(hintId: number, title: string) {
  db.update(hints).set({ title: title.trim().slice(0, 80) || null }).where(eq(hints.id, hintId)).run();
}

// ---------- Details eines Hinweises ----------

export function listBlocks(hintId: number): HintBlock[] {
  return db.select().from(hintBlocks).where(eq(hintBlocks.hintId, hintId)).orderBy(asc(hintBlocks.position)).all();
}

/** Alle Details mehrerer Hinweise auf einmal, gruppiert nach Hinweis. */
export function blocksByHint(hintIds: number[]): Map<number, HintBlock[]> {
  const out = new Map<number, HintBlock[]>(hintIds.map((id) => [id, []]));
  if (!hintIds.length) return out;
  const rows = db
    .select()
    .from(hintBlocks)
    .where(inArray(hintBlocks.hintId, hintIds))
    .orderBy(asc(hintBlocks.hintId), asc(hintBlocks.position))
    .all();
  for (const b of rows) out.get(b.hintId)?.push(b);
  return out;
}

/** Detail nur liefern, wenn es zu einer Jagd dieses Nutzers gehört. */
export function getOwnedBlock(ownerId: number, blockId: number): HintBlock | undefined {
  const row = db
    .select({ block: hintBlocks })
    .from(hintBlocks)
    .innerJoin(hints, eq(hints.id, hintBlocks.hintId))
    .innerJoin(hunts, eq(hunts.id, hints.huntId))
    .where(and(eq(hintBlocks.id, blockId), eq(hunts.ownerId, ownerId)))
    .get();
  return row?.block;
}

export function createBlock(hintId: number, type: BlockType): HintBlock {
  return sqlite.transaction(() => {
    const position = listBlocks(hintId).length + 1;
    return db.insert(hintBlocks).values({ hintId, position, type }).returning().get();
  })();
}

export function updateBlock(
  blockId: number,
  data: Partial<Pick<HintBlock, "text" | "photoPath" | "photoOriginalPath" | "filterSettings" | "mapPath" | "mapData">>,
) {
  db.update(hintBlocks).set(data).where(eq(hintBlocks.id, blockId)).run();
}

/** Reihenfolge der Details ändern. Die QR-Codes bleiben gleich, es ändert sich ja nur der Inhalt. */
export function reorderBlocks(hintId: number, orderedIds: number[]) {
  sqlite.transaction(() => {
    const current = listBlocks(hintId);
    const known = new Set(current.map((b) => b.id));
    if (orderedIds.length !== current.length || !orderedIds.every((id) => known.has(id))) {
      throw new Error("order-mismatch");
    }
    orderedIds.forEach((id, i) => db.update(hintBlocks).set({ position: i + 1 }).where(eq(hintBlocks.id, id)).run());
  })();
}

export function deleteBlock(block: HintBlock) {
  removeBlockFiles(block);
  sqlite.transaction(() => {
    db.delete(hintBlocks).where(eq(hintBlocks.id, block.id)).run();
    listBlocks(block.hintId).forEach((b, i) => {
      if (b.position !== i + 1) db.update(hintBlocks).set({ position: i + 1 }).where(eq(hintBlocks.id, b.id)).run();
    });
  })();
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
      throw new Error("order-mismatch");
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
  removeHintFiles(target.id);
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

function removeBlockFiles(b: HintBlock) {
  for (const f of [b.photoPath, b.photoOriginalPath, b.mapPath]) if (f) deleteUpload(f);
}

function removeHintFiles(hintId: number) {
  for (const b of listBlocks(hintId)) removeBlockFiles(b);
}

/** Kurzinfo für Listen: erster Text und erstes Bild (Foto oder Karte) eines Hinweises. */
export function hintSummary(blocks: HintBlock[]): { text: string; thumb: string | null } {
  const text = blocks.find((b) => b.type === "text" && b.text.trim())?.text ?? "";
  const thumb = blocks.map((b) => (b.type === "image" ? b.photoPath : b.type === "map" ? b.mapPath : null)).find(Boolean) ?? null;
  return { text, thumb };
}

// ---------- Spielende ----------

export type PublicBlock =
  | { type: "text"; text: string }
  | { type: "image"; url: string }
  | { type: "map"; url: string };

export type PublicHint = {
  token: string;
  position: number;
  total: number;
  blocks: PublicBlock[];
  isLast: boolean;
  /** Nur am Ziel: Einladungslink (Pfad) der Person, die die Jagd gebaut hat. */
  invite: string | null;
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

/** Nur fertige Details gehen an die Spielenden: leere Texte und ungespeicherte Bilder fallen weg. */
function toPublicBlock(b: HintBlock): PublicBlock | null {
  if (b.type === "text") return b.text.trim() ? { type: "text", text: b.text } : null;
  if (b.type === "image") return b.photoPath ? { type: "image", url: `/api/files/${b.photoPath}` } : null;
  return b.mapPath ? { type: "map", url: `/api/files/${b.mapPath}` } : null;
}

export function toPublicHint(hint: Hint, hunt: Hunt, total: number, blocks = listBlocks(hint.id)): PublicHint {
  return {
    token: hint.token,
    position: hint.position,
    total,
    blocks: blocks.map(toPublicBlock).filter((b): b is PublicBlock => b !== null),
    isLast: hint.isLast,
    invite: hint.isLast ? `/register?invite=${encodeURIComponent(ensureInviteCode(hunt.ownerId))}` : null,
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
