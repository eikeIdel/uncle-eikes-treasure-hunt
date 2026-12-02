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
  text TEXT NOT NULL DEFAULT '',
  photo_path TEXT,
  photo_original_path TEXT,
  filter_settings TEXT,
  map_path TEXT,
  map_data TEXT,
  is_last INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS hints_hunt_pos ON hints(hunt_id, position);
`;

function open() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const sqlite = new Database(path.join(DATA_DIR, "treasure.db"));
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(BOOTSTRAP);

  // Ersten Admin aus den Umgebungsvariablen anlegen, solange es ihn noch nicht gibt.
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    const exists = sqlite.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (!exists) {
      sqlite
        .prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)")
        .run(email, hashPassword(password));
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
