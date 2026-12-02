// Fortschritt der Spielenden im Browser: gefundene Tokens je Schnitzeljagd.
// Wird bei jedem Scan an den Server geschickt, der daraus die Reihenfolge prüft.

const KEY = "treasure:found:v1";

type Store = Record<string, string[]>;

function read(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as Store) : {};
  } catch {
    return {};
  }
}

function write(s: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* privater Modus o. Ä.: Fortschritt gilt dann nur für diese Seite */
  }
}

export function allFoundTokens(): string[] {
  return Object.values(read()).flat();
}

export function foundTokens(publicId: string): string[] {
  return read()[publicId] ?? [];
}

export function addFound(publicId: string, token: string) {
  const s = read();
  const list = s[publicId] ?? [];
  if (!list.includes(token)) s[publicId] = [...list, token];
  write(s);
}

export function removeStale(publicId: string, stale: string[]) {
  if (!stale.length) return;
  const s = read();
  s[publicId] = (s[publicId] ?? []).filter((t) => !stale.includes(t));
  write(s);
}

export function lastHuntId(): string | null {
  const keys = Object.keys(read());
  return keys.at(-1) ?? null;
}
