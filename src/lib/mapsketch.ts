// Datenmodell und Geometrie der Karten-Skizze. Alles ist reines TypeScript ohne DOM,
// damit es sich leicht testen lässt.

/** Logische Größe der Zeichenfläche (SVG-viewBox). Seitenverhältnis 4:3. */
export const W = 1000;
export const H = 750;
const TILE = 256;

/** Kartenausschnitt: Mittelpunkt und Zoomstufe, bei der die Fläche genau W Pixel breit ist. */
export type MapView = { lat: number; lng: number; z: number };

export type FeatureKind = "major" | "road" | "path" | "rail" | "water" | "waterway" | "green" | "building";

export type Feature = {
  kind: FeatureKind;
  name?: string;
  /** Punkte in Zeichenflächen-Koordinaten */
  pts: [number, number][];
  closed: boolean;
};

export type AutoSettings = {
  enabled: boolean;
  roughness: number; // 0..3
  detail: 1 | 2 | 3; // 1 Hauptstraßen, 2 alle Straßen, 3 auch Wege
  buildings: boolean;
  labels: boolean;
};

export type Item =
  | { id: string; t: "stroke"; pts: [number, number, number][]; size: number }
  | { id: string; t: "text"; x: number; y: number; rot: number; size: number; text: string }
  | { id: string; t: "x"; x: number; y: number; size: number }
  | { id: string; t: "arrow"; x1: number; y1: number; x2: number; y2: number };

export type MapData = {
  v: 1;
  view: MapView | null;
  features: Feature[] | null;
  auto: AutoSettings;
  hidden: number[];
  items: Item[];
  paper: "white" | "parchment";
};

export const DEFAULT_AUTO: AutoSettings = { enabled: true, roughness: 1.2, detail: 2, buildings: true, labels: true };

export function emptyMapData(): MapData {
  return { v: 1, view: null, features: null, auto: { ...DEFAULT_AUTO }, hidden: [], items: [], paper: "white" };
}

export function parseMapData(json: string | null | undefined): MapData | null {
  if (!json) return null;
  try {
    const d = JSON.parse(json);
    if (d?.v !== 1) return null;
    return { ...emptyMapData(), ...d, auto: { ...DEFAULT_AUTO, ...d.auto } };
  } catch {
    return null;
  }
}

// ---------- Web-Mercator (wie Leaflet/OSM, 256er-Kacheln) ----------

export function project(lat: number, lng: number, z: number): [number, number] {
  const s = TILE * 2 ** z;
  const sin = Math.sin((Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180);
  return [((lng + 180) / 360) * s, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s];
}

export function unproject(x: number, y: number, z: number): [number, number] {
  const s = TILE * 2 ** z;
  const n = Math.PI - (2 * Math.PI * y) / s;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return [lat, (x / s) * 360 - 180];
}

export function toView(view: MapView, lat: number, lng: number): [number, number] {
  const [cx, cy] = project(view.lat, view.lng, view.z);
  const [x, y] = project(lat, lng, view.z);
  return [round1(x - cx + W / 2), round1(y - cy + H / 2)];
}

/** Begrenzung des Ausschnitts als [Süd, West, Nord, Ost]. */
export function viewBounds(view: MapView): [number, number, number, number] {
  const [cx, cy] = project(view.lat, view.lng, view.z);
  const [n, w] = unproject(cx - W / 2, cy - H / 2, view.z);
  const [s, e] = unproject(cx + W / 2, cy + H / 2, view.z);
  return [s, w, n, e];
}

/** Zoomstufe für Leaflet, damit ein Container der Breite `containerWidth` denselben Ausschnitt zeigt. */
export function leafletZoom(view: MapView, containerWidth: number) {
  return view.z + Math.log2(containerWidth / W);
}

export function viewFromLeaflet(lat: number, lng: number, zoom: number, containerWidth: number): MapView {
  return { lat, lng, z: zoom + Math.log2(W / containerWidth) };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

// ---------- OpenStreetMap über Overpass ----------

export const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
export const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

export function overpassQuery(view: MapView): string {
  const [s, w, n, e] = viewBounds(view).map((v) => v.toFixed(6));
  const bb = `(${s},${w},${n},${e})`;
  return `[out:json][timeout:25];
(
  way["highway"]${bb};
  way["building"]${bb};
  way["natural"="water"]${bb};
  way["waterway"]${bb};
  way["leisure"~"^(park|garden|playground|pitch|nature_reserve)$"]${bb};
  way["landuse"~"^(grass|meadow|forest|recreation_ground|village_green|cemetery|allotments)$"]${bb};
  way["natural"~"^(wood|scrub|grassland)$"]${bb};
  way["railway"="rail"]${bb};
);
out geom;`;
}

const MAJOR = /^(motorway|trunk|primary|secondary|tertiary)(_link)?$/;
const ROAD = /^(residential|unclassified|living_street|road|service|pedestrian)$/;
const PATH = /^(footway|path|cycleway|track|steps|bridleway)$/;

type OverpassWay = { type: string; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[] };

export function classify(tags: Record<string, string>): FeatureKind | null {
  const hw = tags.highway;
  if (hw) {
    if (MAJOR.test(hw)) return "major";
    if (ROAD.test(hw)) return "road";
    if (PATH.test(hw)) return "path";
    return null;
  }
  if (tags.building) return "building";
  if (tags.railway === "rail") return "rail";
  if (tags.natural === "water") return "water";
  if (tags.waterway) return tags.waterway === "riverbank" ? "water" : "waterway";
  if (tags.leisure || tags.landuse || tags.natural) return "green";
  return null;
}

const DRAW_ORDER: FeatureKind[] = ["green", "water", "waterway", "building", "rail", "path", "road", "major"];

export function featuresFromOverpass(json: { elements?: OverpassWay[] }, view: MapView): Feature[] {
  const out: Feature[] = [];
  for (const el of json.elements ?? []) {
    if (el.type !== "way" || !el.geometry || el.geometry.length < 2) continue;
    const kind = classify(el.tags ?? {});
    if (!kind) continue;
    const pts = el.geometry.map((g) => toView(view, g.lat, g.lon));
    const first = el.geometry[0];
    const last = el.geometry[el.geometry.length - 1];
    const closed = first.lat === last.lat && first.lon === last.lon && !["major", "road", "path", "rail", "waterway"].includes(kind);
    out.push({ kind, name: el.tags?.name, pts: simplify(pts, 0.8), closed });
  }
  out.sort((a, b) => DRAW_ORDER.indexOf(a.kind) - DRAW_ORDER.indexOf(b.kind));
  return out;
}

/** Douglas-Peucker, spart Speicher und macht die Rough.js-Linien ruhiger. */
export function simplify(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distToSegment(pts[i], pts[a], pts[b]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > tol && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

export function distToSegment(p: readonly number[], a: readonly number[], b: readonly number[]) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

export function visibleFeature(f: Feature, auto: AutoSettings) {
  if (f.kind === "building") return auto.buildings;
  if (f.kind === "path") return auto.detail >= 3;
  if (f.kind === "road") return auto.detail >= 2 || !!f.name;
  return true;
}

/** Nächste benannte Straße an einem Punkt, mit Drehwinkel entlang der Straße (Straßennamen-Hilfe). */
export function nearestStreet(features: Feature[] | null, x: number, y: number, maxDist = 22) {
  if (!features) return null;
  let best: { name: string; rot: number; dist: number } | null = null;
  for (const f of features) {
    if (!f.name || !["major", "road", "path"].includes(f.kind)) continue;
    for (let i = 1; i < f.pts.length; i++) {
      const a = f.pts[i - 1];
      const b = f.pts[i];
      const d = distToSegment([x, y], a, b);
      if (d < maxDist && (!best || d < best.dist)) {
        let rot = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
        if (rot > 90) rot -= 180;
        if (rot <= -90) rot += 180;
        best = { name: f.name, rot: Math.round(rot), dist: d };
      }
    }
  }
  return best;
}

/** Schneidet eine Strecke auf ein Rechteck zu (Liang-Barsky). */
function clipSegment(a: [number, number], b: [number, number], x0: number, y0: number, x1: number, y1: number) {
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const edges: [number, number][] = [
    [-dx, a[0] - x0],
    [dx, x1 - a[0]],
    [-dy, a[1] - y0],
    [dy, y1 - a[1]],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  return [
    [a[0] + t0 * dx, a[1] + t0 * dy],
    [a[0] + t1 * dx, a[1] + t1 * dy],
    t0 > 0,
    t1 < 1,
  ] as const;
}

/** Sichtbare Teilstücke einer Linie innerhalb des (verkleinerten) Ausschnitts. */
function visibleRuns(pts: [number, number][], margin: number): [number, number][][] {
  const runs: [number, number][][] = [];
  let run: [number, number][] = [];
  for (let i = 1; i < pts.length; i++) {
    const c = clipSegment(pts[i - 1], pts[i], margin, margin, W - margin, H - margin);
    if (!c) {
      if (run.length > 1) runs.push(run);
      run = [];
      continue;
    }
    const [p, q, cutStart, cutEnd] = c;
    if (!run.length || cutStart) {
      if (run.length > 1) runs.push(run);
      run = [p as [number, number]];
    }
    run.push(q as [number, number]);
    if (cutEnd) {
      runs.push(run);
      run = [];
    }
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

/**
 * Für jeden Straßennamen den längsten sichtbaren Abschnitt suchen, an dem der
 * Name entlang geschrieben wird. Leserichtung von links nach rechts bzw. oben nach unten.
 */
export function streetLabels(features: Feature[], auto: AutoSettings, hidden: Set<number>, fontSize: number) {
  const best = new Map<string, { pts: [number, number][]; len: number }>();
  features.forEach((f, i) => {
    if (!f.name || hidden.has(i) || !["major", "road", "path"].includes(f.kind) || !visibleFeature(f, auto)) return;
    for (const run of visibleRuns(f.pts, fontSize)) {
      let len = 0;
      for (let k = 1; k < run.length; k++) len += Math.hypot(run[k][0] - run[k - 1][0], run[k][1] - run[k - 1][1]);
      const cur = best.get(f.name);
      if (!cur || len > cur.len) best.set(f.name, { pts: run, len });
    }
  });
  const labels: { name: string; d: string }[] = [];
  for (const [name, { pts, len }] of best) {
    if (len < name.length * fontSize * 0.5 + 20) continue;
    const first = pts[0];
    const last = pts[pts.length - 1];
    const flip = Math.abs(last[0] - first[0]) > Math.abs(last[1] - first[1]) * 0.3 ? last[0] < first[0] : last[1] < first[1];
    const ordered = flip ? [...pts].reverse() : pts;
    labels.push({ name, d: "M" + ordered.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L") });
  }
  return labels;
}

/** Trifft der Radierer ein Element? */
export function hitItem(it: Item, x: number, y: number, r: number): boolean {
  switch (it.t) {
    case "stroke":
      for (let i = 0; i < it.pts.length; i++) {
        const a = it.pts[Math.max(0, i - 1)];
        if (distToSegment([x, y], a, it.pts[i]) < r + it.size / 2) return true;
      }
      return false;
    case "x":
      return Math.hypot(it.x - x, it.y - y) < r + it.size / 2;
    case "arrow":
      return distToSegment([x, y], [it.x1, it.y1], [it.x2, it.y2]) < r + 4;
    case "text": {
      // grob: gedrehtes Rechteck um den Text
      const a = (-it.rot * Math.PI) / 180;
      const dx = x - it.x;
      const dy = y - it.y;
      const lx = dx * Math.cos(a) - dy * Math.sin(a);
      const ly = dx * Math.sin(a) + dy * Math.cos(a);
      const halfW = (it.text.length * it.size * 0.45) / 2 + r;
      return Math.abs(lx) < halfW && Math.abs(ly) < it.size * 0.6 + r;
    }
  }
}

export function hitFeature(f: Feature, x: number, y: number, r: number): boolean {
  if (f.closed) {
    // Punkt im Polygon
    let c = false;
    for (let i = 0, j = f.pts.length - 1; i < f.pts.length; j = i++) {
      const [xi, yi] = f.pts[i];
      const [xj, yj] = f.pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    if (c) return true;
  }
  for (let i = 1; i < f.pts.length; i++) if (distToSegment([x, y], f.pts[i - 1], f.pts[i]) < r) return true;
  return false;
}
