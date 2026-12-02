import path from "node:path";

// Laufzeit-Verzeichnis für Datenbank und Bilder (in Coolify ein Volume unter /data).
export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || "./data");
export const UPLOAD_DIR = path.join(/*turbopackIgnore: true*/ DATA_DIR, "uploads");
