import "server-only";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import { DATA_DIR } from "@/lib/paths";
import { hashPassword } from "@/lib/password";

// Tabellen werden beim Start angelegt. Für ein so kleines Schema ist das
// einfacher als ein eigener Migrationsschritt im Deployment.
const BOOTSTRAP = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hunts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  public_id TEXT NOT NULL UNIQUE,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  needs_reprint INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hints (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hunt_id INTEGER NOT NULL REFERENCES hunts(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  token TEXT NOT NULL UNIQUE,
  title TEXT,
  is_last INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS hints_hunt_pos ON hints(hunt_id, position);
CREATE TABLE IF NOT EXISTS hint_blocks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hint_id INTEGER NOT NULL REFERENCES hints(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  type TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  photo_path TEXT,
  photo_original_path TEXT,
  filter_settings TEXT,
  map_path TEXT,
  map_data TEXT
);
CREATE INDEX IF NOT EXISTS hint_blocks_hint_pos ON hint_blocks(hint_id, position);
CREATE TABLE IF NOT EXISTS pending_signups (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  consented_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  invited_by INTEGER
);
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
`;

function columns(sqlite: Database.Database, table: string): string[] {
  return (sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
}

/** Ältere Datenbanken nachziehen. Läuft bei jedem Start, ändert aber nur, was noch fehlt. */
function migrate(sqlite: Database.Database) {
  sqlite.transaction(() => {
    const userCols = columns(sqlite, "users");
    if (!userCols.includes("created_at")) sqlite.exec("ALTER TABLE users ADD COLUMN created_at INTEGER");
    if (!userCols.includes("consented_at")) sqlite.exec("ALTER TABLE users ADD COLUMN consented_at INTEGER");
    if (!columns(sqlite, "hints").includes("title")) sqlite.exec("ALTER TABLE hints ADD COLUMN title TEXT");
    if (!userCols.includes("invite_code")) sqlite.exec("ALTER TABLE users ADD COLUMN invite_code TEXT");
    if (!userCols.includes("invited_by")) sqlite.exec("ALTER TABLE users ADD COLUMN invited_by INTEGER");
    sqlite.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_invite_code ON users(invite_code)");
    if (!columns(sqlite, "pending_signups").includes("invited_by")) sqlite.exec("ALTER TABLE pending_signups ADD COLUMN invited_by INTEGER");

    // Früher hatte ein Hinweis feste Felder (Foto, Text, Karte). Daraus werden Details in genau
    // der Reihenfolge, in der die Spielenden sie bisher gesehen haben.
    if (columns(sqlite, "hints").includes("photo_path")) {
      type Old = {
        id: number;
        text: string;
        photo_path: string | null;
        photo_original_path: string | null;
        filter_settings: string | null;
        map_path: string | null;
        map_data: string | null;
      };
      const old = sqlite
        .prepare("SELECT id, text, photo_path, photo_original_path, filter_settings, map_path, map_data FROM hints")
        .all() as Old[];
      const insert = sqlite.prepare(
        `INSERT INTO hint_blocks (hint_id, position, type, text, photo_path, photo_original_path, filter_settings, map_path, map_data)
         VALUES (@hintId, @position, @type, @text, @photoPath, @photoOriginalPath, @filterSettings, @mapPath, @mapData)`,
      );
      for (const h of old) {
        const blocks = [];
        if (h.photo_path || h.photo_original_path)
          blocks.push({ type: "image", photoPath: h.photo_path, photoOriginalPath: h.photo_original_path, filterSettings: h.filter_settings });
        if (h.text.trim()) blocks.push({ type: "text", text: h.text });
        if (h.map_path || h.map_data) blocks.push({ type: "map", mapPath: h.map_path, mapData: h.map_data });
        blocks.forEach((b, i) =>
          insert.run({
            hintId: h.id,
            position: i + 1,
            text: "",
            photoPath: null,
            photoOriginalPath: null,
            filterSettings: null,
            mapPath: null,
            mapData: null,
            ...b,
          }),
        );
      }
      for (const col of ["text", "photo_path", "photo_original_path", "filter_settings", "map_path", "map_data"]) {
        sqlite.exec(`ALTER TABLE hints DROP COLUMN ${col}`);
      }
    }
  })();
}

function open() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const sqlite = new Database(path.join(DATA_DIR, "treasure.db"));
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(BOOTSTRAP);
  migrate(sqlite);

  // Ersten Admin aus den Umgebungsvariablen anlegen, solange es ihn noch nicht gibt.
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    const exists = sqlite.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (!exists) {
      sqlite
        .prepare("INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)")
        .run(email, hashPassword(password), Date.now());
    }
  }
  return { orm: drizzle(sqlite, { schema }), sqlite };
}

const g = globalThis as unknown as { __treasureDb?: ReturnType<typeof open> };
const conn = () => g.__treasureDb ?? (g.__treasureDb = open());

/** Öffnet die Datenbank erst beim ersten Zugriff, nicht schon beim Build. */
function lazy<T extends object>(get: () => T): T {
  return new Proxy({} as T, {
    get(_t, key) {
      const target = get();
      const value = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

export const db = lazy(() => conn().orm);
/** Rohzugriff für Transaktionen (better-sqlite3 ist synchron). */
export const sqlite = lazy(() => conn().sqlite);
export { schema };
