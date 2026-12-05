import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at"),
  consentedAt: integer("consented_at"),
  /** Dauerhafter Einladungslink dieses Kontos; ein neuer ersetzt den alten. */
  inviteCode: text("invite_code").unique(),
  invitedBy: integer("invited_by"),
});

/** Link zum Zurücksetzen des Passworts; gespeichert wird nur der Hash des Tokens. */
export const passwordResets = sqliteTable("password_resets", {
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
});

/** Registrierung, die noch auf den Klick in der Bestätigungs-Mail wartet (Double-Opt-in). */
export const pendingSignups = sqliteTable("pending_signups", {
  tokenHash: text("token_hash").primaryKey(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  consentedAt: integer("consented_at").notNull(),
  expiresAt: integer("expires_at").notNull(),
  invitedBy: integer("invited_by"),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
});

export const hunts = sqliteTable("hunts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  publicId: text("public_id").notNull().unique(),
  ownerId: integer("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  needsReprint: integer("needs_reprint", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
});

export const hints = sqliteTable("hints", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  huntId: integer("hunt_id")
    .notNull()
    .references(() => hunts.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  token: text("token").notNull().unique(),
  title: text("title"),
  isLast: integer("is_last", { mode: "boolean" }).notNull().default(false),
});

export const BLOCK_TYPES = ["text", "image", "map"] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

/** Ein Detail eines Hinweises: Text, Bild oder Karte, in frei wählbarer Reihenfolge. */
export const hintBlocks = sqliteTable("hint_blocks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  hintId: integer("hint_id")
    .notNull()
    .references(() => hints.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  type: text("type", { enum: BLOCK_TYPES }).notNull(),
  text: text("text").notNull().default(""),
  photoPath: text("photo_path"),
  photoOriginalPath: text("photo_original_path"),
  filterSettings: text("filter_settings"),
  mapPath: text("map_path"),
  mapData: text("map_data"),
});

export type Hunt = typeof hunts.$inferSelect;
export type Hint = typeof hints.$inferSelect;
export type HintBlock = typeof hintBlocks.$inferSelect;
