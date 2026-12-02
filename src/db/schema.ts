import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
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
  text: text("text").notNull().default(""),
  photoPath: text("photo_path"),
  photoOriginalPath: text("photo_original_path"),
  filterSettings: text("filter_settings"),
  mapPath: text("map_path"),
  mapData: text("map_data"),
  isLast: integer("is_last", { mode: "boolean" }).notNull().default(false),
});

export type Hunt = typeof hunts.$inferSelect;
export type Hint = typeof hints.$inferSelect;
