"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap } from "leaflet";
import {
  H,
  NOMINATIM_URL,
  OVERPASS_URL,
  W,
  emptyMapData,
  featuresFromOverpass,
  hitFeature,
  hitItem,
  leafletZoom,
  nearestStreet,
  overpassQuery,
  viewFromLeaflet,
  visibleFeature,
  type Item,
  type MapData,
} from "@/lib/mapsketch";
import { AutoLayer, Frame, HAND_FONT, ItemView } from "./layers";
import { exportPng } from "./exportPng";
import { Segmented } from "../SketchEditor";

type Tool = "pen" | "thick" | "arrow" | "x" | "text" | "move" | "eraser";
type Phase = "locate" | "draw";
type Snapshot = Pick<MapData, "items" | "hidden">;
type TextDialog = { id?: string; x: number; y: number; rot: number; size: number; text: string; suggestion?: string };
type SearchResult = { display_name: string; lat: string; lon: string; boundingbox?: [string, string, string, string] };

const TOOLS: { id: Tool; label: string; title: string }[] = [
  { id: "pen", label: "✎ Stift", title: "Freihand, dünn" },
  { id: "thick", label: "✎ Dick", title: "Freihand, dick" },
  { id: "arrow", label: "➜ Pfeil", title: "Pfeil ziehen" },
  { id: "x", label: "✕ Ziel", title: "X für das Ziel setzen" },
  { id: "text", label: "T Text", title: "Text setzen – auf eine Straße tippen schlägt ihren Namen vor" },
  { id: "move", label: "✥ Verschieben", title: "Text, X, Pfeil oder Strich verschieben" },
  { id: "eraser", label: "⌫ Radierer", title: "Elemente oder Kartendetails wegradieren" },
];

const MIN_ZOOM_FOR_DATA = 14;
const PAPER = { white: "#fbf8f1", parchment: "#f1e3c2" } as const;
const uid = () => Math.random().toString(36).slice(2, 10);

export default function MapSketch({
  hintId,
  initial,
  onSaved,
}: {
  hintId: number;
  initial: MapData | null;
  onSaved: (mapPath: string | null) => void;
}) {
  const [data, setData] = useState<MapData>(initial ?? emptyMapData());
  const [phase, setPhase] = useState<Phase>(initial ? "draw" : "locate");
  const [tool, setTool] = useState<Tool>("pen");
  const [showTemplate, setShowTemplate] = useState(true);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [draft, setDraftState] = useState<Item | null>(null);
  // Der Entwurf lebt zusätzlich in einem Ref: Schnelle Pointer-Events kommen sonst
  // an, bevor React neu gerendert hat, und würden einen veralteten Stand sehen.
  const draftRef = useRef<Item | null>(null);
  const setDraft = (d: Item | null) => {
    draftRef.current = d;
    setDraftState(d);
  };
  const [dialog, setDialog] = useState<TextDialog | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<{ kind: "info" | "error" | "ok"; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [leafletZoomNow, setLeafletZoomNow] = useState(6);
  const [mapReady, setMapReady] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const mapDivRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const dragRef = useRef<{ id: string; lastX: number; lastY: number } | null>(null);
  const erasingRef = useRef(false);

  // ---------- Leaflet ----------
  useEffect(() => {
    let disposed = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (disposed || !mapDivRef.current || mapRef.current) return;
      const map = L.map(mapDivRef.current, { zoomControl: true, zoomSnap: 0.25, attributionControl: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende',
      }).addTo(map);
      map.on("zoomend", () => setLeafletZoomNow(map.getZoom()));
      if (initial?.view) {
        map.setView([initial.view.lat, initial.view.lng], leafletZoom(initial.view, mapDivRef.current.clientWidth));
      } else {
        map.setView([51.16, 10.45], 6);
      }
      setLeafletZoomNow(map.getZoom());
      mapRef.current = map;
      setMapReady(true);
    })();
    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Im Zeichenmodus liegt die Karte fest und exakt unter der Zeichenfläche. */
  const view = data.view;
  useEffect(() => {
    const sync = () => {
      const map = mapRef.current;
      const div = mapDivRef.current;
      if (!map || !div) return;
      map.invalidateSize({ animate: false });
      const handlers = [map.dragging, map.scrollWheelZoom, map.doubleClickZoom, map.touchZoom, map.boxZoom, map.keyboard];
      if (phase === "draw") {
        handlers.forEach((h) => h?.disable());
        if (view) {
          map.options.zoomSnap = 0;
          map.setView([view.lat, view.lng], leafletZoom(view, div.clientWidth), { animate: false });
        }
      } else {
        handlers.forEach((h) => h?.enable());
        map.options.zoomSnap = 0.25;
      }
    };
    sync();
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase, view, mapReady]);

  // ---------- Ort wählen ----------
  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setBusy("Suche …");
    setResults(null);
    try {
      const url = `${NOMINATIM_URL}?format=jsonv2&limit=6&accept-language=de&q=${encodeURIComponent(query.trim())}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error();
      setResults(await res.json());
    } catch {
      setStatus({ kind: "error", text: "Die Adresssuche ist gerade nicht erreichbar. Verschieb die Karte einfach von Hand." });
    } finally {
      setBusy(null);
    }
  }

  function goTo(r: SearchResult) {
    const map = mapRef.current;
    if (!map) return;
    if (r.boundingbox) {
      const [s, n, w, e] = r.boundingbox.map(Number);
      map.fitBounds([[s, w], [n, e]], { maxZoom: 17 });
    } else map.setView([Number(r.lat), Number(r.lon)], 17);
    setResults(null);
  }

  function locateMe() {
    navigator.geolocation?.getCurrentPosition(
      (p) => mapRef.current?.setView([p.coords.latitude, p.coords.longitude], 17),
      () => setStatus({ kind: "error", text: "Standort nicht verfügbar. Erlaube den Zugriff oder such nach einer Adresse." }),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function takeView() {
    const map = mapRef.current;
    const div = mapDivRef.current;
    if (!map || !div) return;
    if (data.items.length && !confirm("Ein neuer Ausschnitt löscht deine bisherigen Zeichnungen auf dieser Karte. Weiter?")) return;
    const c = map.getCenter();
    const view = viewFromLeaflet(c.lat, c.lng, map.getZoom(), div.clientWidth);
    setHistory([]);
    setData((d) => ({ ...d, view, features: null, hidden: [], items: [] }));
    setPhase("draw");
    setDirty(true);
    setStatus(null);
    if (map.getZoom() < MIN_ZOOM_FOR_DATA) {
      setStatus({ kind: "info", text: "Für die automatische Skizze bitte näher heranzoomen. Abpausen geht trotzdem." });
      return;
    }
    setBusy("Lade Straßen und Gebäude von OpenStreetMap …");
    try {
      const res = await fetch(OVERPASS_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(overpassQuery(view)),
      });
      if (!res.ok) throw new Error(String(res.status));
      const features = featuresFromOverpass(await res.json(), view);
      setData((d) => (d.view === view ? { ...d, features } : d));
      if (!features.length) setStatus({ kind: "info", text: "In diesem Ausschnitt gibt es keine Kartendaten. Pausen kannst du trotzdem." });
    } catch {
      setStatus({
        kind: "error",
        text: "Die Straßendaten ließen sich nicht laden (OpenStreetMap ist evtl. überlastet). Du kannst die Karte trotzdem abpausen oder es gleich noch mal versuchen.",
      });
    } finally {
      setBusy(null);
    }
  }

  function blankSheet() {
    if (data.items.length && !confirm("Das löscht deine bisherigen Zeichnungen auf dieser Karte. Weiter?")) return;
    setData((d) => ({ ...d, view: null, features: null, hidden: [], items: [] }));
    setHistory([]);
    setPhase("draw");
    setDirty(true);
  }

  // ---------- Zeichnen ----------
  function commit(update: (d: MapData) => MapData) {
    setHistory((h) => [...h.slice(-60), { items: data.items, hidden: data.hidden }]);
    setData(update);
    setDirty(true);
  }

  function undo() {
    const last = history.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    setData((d) => ({ ...d, ...last }));
    setDirty(true);
  }

  function svgPoint(e: React.PointerEvent | PointerEvent): [number, number] {
    const svg = svgRef.current!;
    const r = svg.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  }

  function topItemAt(x: number, y: number, r: number) {
    for (let i = data.items.length - 1; i >= 0; i--) if (hitItem(data.items[i], x, y, r)) return data.items[i];
    return null;
  }

  function eraseAt(x: number, y: number, first: boolean) {
    const r = 10;
    const hitItems = data.items.filter((it) => hitItem(it, x, y, r)).map((it) => it.id);
    let hitFeat: number | null = null;
    if (!hitItems.length && data.features && data.auto.enabled) {
      for (let i = data.features.length - 1; i >= 0; i--) {
        const f = data.features[i];
        if (data.hidden.includes(i) || !visibleFeature(f, data.auto)) continue;
        if (hitFeature(f, x, y, 6)) {
          hitFeat = i;
          break;
        }
      }
    }
    if (!hitItems.length && hitFeat === null) return;
    const apply = (d: MapData): MapData => ({
      ...d,
      items: d.items.filter((it) => !hitItems.includes(it.id)),
      hidden: hitFeat !== null ? [...d.hidden, hitFeat] : d.hidden,
    });
    if (first) commit(apply);
    else {
      setData(apply);
      setDirty(true);
    }
  }

  function onPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (phase !== "draw" || dialog) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = svgPoint(e);
    const pressure = e.pointerType === "pen" ? e.pressure : 0.5;
    switch (tool) {
      case "pen":
      case "thick":
        setDraft({ id: uid(), t: "stroke", pts: [[x, y, pressure]], size: tool === "pen" ? 4 : 9 });
        break;
      case "arrow":
        setDraft({ id: uid(), t: "arrow", x1: x, y1: y, x2: x, y2: y });
        break;
      case "x":
        commit((d) => ({ ...d, items: [...d.items, { id: uid(), t: "x", x, y, size: 34 }] }));
        break;
      case "text": {
        const hit = topItemAt(x, y, 4);
        if (hit?.t === "text") {
          setDialog({ id: hit.id, x: hit.x, y: hit.y, rot: hit.rot, size: hit.size, text: hit.text });
        } else {
          const street = nearestStreet(data.features, x, y);
          setDialog({ x, y, rot: street?.rot ?? 0, size: 18, text: street?.name ?? "", suggestion: street?.name });
        }
        break;
      }
      case "move": {
        const hit = topItemAt(x, y, 8);
        if (hit) {
          setHistory((h) => [...h.slice(-60), { items: data.items, hidden: data.hidden }]);
          dragRef.current = { id: hit.id, lastX: x, lastY: y };
        }
        break;
      }
      case "eraser":
        erasingRef.current = true;
        eraseAt(x, y, true);
        break;
    }
  }

  function onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (phase !== "draw") return;
    const [x, y] = svgPoint(e);
    const cur = draftRef.current;
    if (cur?.t === "stroke") {
      const pressure = e.pointerType === "pen" ? e.pressure : 0.5;
      setDraft({ ...cur, pts: [...cur.pts, [x, y, pressure]] });
    } else if (cur?.t === "arrow") {
      setDraft({ ...cur, x2: x, y2: y });
    } else if (dragRef.current) {
      const drag = dragRef.current;
      const dx = x - drag.lastX;
      const dy = y - drag.lastY;
      drag.lastX = x;
      drag.lastY = y;
      setData((d) => ({ ...d, items: d.items.map((it) => (it.id === drag.id ? moveItem(it, dx, dy) : it)) }));
      setDirty(true);
    } else if (erasingRef.current) {
      eraseAt(x, y, false);
    }
  }

  function onPointerUp() {
    const done = draftRef.current;
    if (done) {
      const ok = done.t === "stroke" ? done.pts.length > 1 : done.t === "arrow" ? Math.hypot(done.x2 - done.x1, done.y2 - done.y1) > 12 : true;
      if (ok) commit((d) => ({ ...d, items: [...d.items, done] }));
      setDraft(null);
    }
    dragRef.current = null;
    erasingRef.current = false;
  }

  function saveText() {
    if (!dialog) return;
    const text = dialog.text.trim();
    commit((d) => {
      const others = d.items.filter((it) => it.id !== dialog.id);
      if (!text) return { ...d, items: others };
      const item: Item = { id: dialog.id ?? uid(), t: "text", x: dialog.x, y: dialog.y, rot: dialog.rot, size: dialog.size, text };
      return { ...d, items: dialog.id ? d.items.map((it) => (it.id === dialog.id ? item : it)) : [...d.items, item] };
    });
    setDialog(null);
  }

  // ---------- Speichern ----------
  async function save() {
    if (!svgRef.current) return;
    setBusy("Speichere Karte …");
    setStatus(null);
    try {
      const png = await exportPng(svgRef.current);
      const form = new FormData();
      form.append("png", png, "karte.png");
      form.append("data", JSON.stringify(data));
      const res = await fetch(`/api/hints/${hintId}/map`, { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Speichern fehlgeschlagen");
      setDirty(false);
      setStatus({ kind: "ok", text: "Karte gespeichert." });
      onSaved(json.mapPath);
    } catch (e) {
      setStatus({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!confirm("Karte von diesem Hinweis entfernen?")) return;
    const res = await fetch(`/api/hints/${hintId}/map`, { method: "DELETE" });
    if (res.ok) {
      setData(emptyMapData());
      setHistory([]);
      setPhase("locate");
      setDirty(false);
      setStatus(null);
      onSaved(null);
    }
  }

  const hasMap = !!data.view;
  const drawing = phase === "draw";

  return (
    <div className="grid gap-3">
      {/* Leiste oben */}
      {phase === "locate" ? (
        <div className="grid gap-2">
          <form onSubmit={search} className="flex flex-wrap gap-2">
            <input
              className="field min-w-0 flex-1"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Adresse oder Ort suchen, z. B. Stadtpark Hamburg"
              aria-label="Adresse suchen"
            />
            <button className="btn btn-ghost" disabled={!!busy}>
              Suchen
            </button>
            <button type="button" className="btn btn-ghost" onClick={locateMe}>
              📍 Mein Standort
            </button>
          </form>
          {results && (
            <ul className="grid max-h-56 gap-1 overflow-auto rounded-lg border border-line bg-paper p-1">
              {results.length === 0 && <li className="p-2 text-sm text-muted">Nichts gefunden.</li>}
              {results.map((r, i) => (
                <li key={i}>
                  <button type="button" onClick={() => goTo(r)} className="w-full rounded-md p-2 text-left text-sm hover:bg-accent-soft">
                    {r.display_name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="Zeichenwerkzeuge">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              title={t.title}
              aria-pressed={tool === t.id}
              onClick={() => setTool(t.id)}
              className={`rounded-lg border px-2.5 py-1.5 text-sm font-semibold ${
                tool === t.id ? "border-accent bg-accent text-white" : "border-line bg-paper text-ink hover:border-accent"
              }`}
            >
              {t.label}
            </button>
          ))}
          <button type="button" className="btn btn-ghost !px-2.5 !py-1.5" onClick={undo} disabled={!history.length} title="Rückgängig">
            ↶ Rückgängig
          </button>
        </div>
      )}

      {/* Bühne: Karte unten, Zeichenfläche oben */}
      <div ref={stageRef} className={`relative w-full overflow-hidden rounded-md border border-line bg-white ${drawing ? "map-locked" : ""}`} style={{ aspectRatio: `${W} / ${H}` }}>
        <div
          ref={mapDivRef}
          className="absolute inset-0"
          style={{ visibility: drawing && (!hasMap || !showTemplate) ? "hidden" : "visible", zIndex: 0 }}
        />
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="absolute inset-0 h-full w-full select-none"
          style={{
            display: drawing ? "block" : "none",
            zIndex: 500,
            touchAction: "none",
            cursor: tool === "move" ? "move" : tool === "text" ? "text" : "crosshair",
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <rect data-paper width={W} height={H} fill={PAPER[data.paper]} fillOpacity={hasMap && showTemplate ? 0.42 : 1} />
          {data.features && data.auto.enabled && <AutoLayer features={data.features} auto={data.auto} hidden={data.hidden} />}
          {data.items.map((it) => (
            <ItemView key={it.id} item={it} />
          ))}
          {draft && (
            <g data-export="skip">
              <ItemView item={draft} />
            </g>
          )}
          {dialog && (
            <text
              data-export="skip"
              x={dialog.x}
              y={dialog.y}
              transform={`rotate(${dialog.rot} ${dialog.x} ${dialog.y})`}
              fontFamily={HAND_FONT}
              fontSize={dialog.size}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#2f5d8a"
            >
              {dialog.text || "…"}
            </text>
          )}
          <Frame w={W} h={H} />
          {hasMap && (
            <text x={W - 18} y={H - 16} textAnchor="end" fontFamily="Karla, sans-serif" fontSize={11} fill="#6d675b">
              © OpenStreetMap-Mitwirkende
            </text>
          )}
        </svg>

        {busy && (
          <div className="absolute inset-x-0 top-0 z-[600] bg-ink/80 px-3 py-2 text-center text-sm text-white" role="status">
            {busy}
          </div>
        )}

        {dialog && (
          <div className="absolute inset-x-2 bottom-2 z-[700] mx-auto grid max-w-md gap-2 rounded-xl border border-line bg-paper p-3 shadow-xl sm:inset-x-auto sm:right-3">
            {dialog.suggestion && !dialog.id && (
              <p className="m-0 text-xs text-muted">Straße erkannt: „{dialog.suggestion}“</p>
            )}
            <input
              autoFocus
              className="field font-hand text-lg"
              value={dialog.text}
              placeholder="Text, z. B. Straßenname"
              onChange={(e) => setDialog({ ...dialog, text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveText();
                if (e.key === "Escape") setDialog(null);
              }}
            />
            <div className="grid grid-cols-2 gap-3">
              <label className="grid text-xs font-semibold">
                Drehen {dialog.rot}°
                <input type="range" min={-90} max={90} value={dialog.rot} onChange={(e) => setDialog({ ...dialog, rot: Number(e.target.value) })} />
              </label>
              <label className="grid text-xs font-semibold">
                Größe
                <input type="range" min={12} max={44} value={dialog.size} onChange={(e) => setDialog({ ...dialog, size: Number(e.target.value) })} />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={saveText}>
                Übernehmen
              </button>
              {dialog.id && (
                <button type="button" className="btn btn-danger" onClick={() => setDialog({ ...dialog, text: "" })}>
                  Leeren
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={() => setDialog(null)}>
                Abbrechen
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Leiste unten */}
      {phase === "locate" ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary" onClick={takeView}>
            Ausschnitt übernehmen
          </button>
          <button type="button" className="btn btn-ghost" onClick={blankSheet}>
            Ohne Karte zeichnen
          </button>
          {initial && (
            <button type="button" className="btn btn-ghost" onClick={() => setPhase("draw")}>
              Abbrechen
            </button>
          )}
          <span className="text-sm text-muted">
            {leafletZoomNow < MIN_ZOOM_FOR_DATA
              ? "Zoom so weit hinein, dass die Straßen rund ums Versteck gut zu sehen sind."
              : "Passt der Ausschnitt? Dann übernehmen."}
          </span>
        </div>
      ) : (
        <div className="grid gap-3 rounded-xl border border-line bg-panel p-3 sm:grid-cols-2">
          <fieldset disabled={!data.features?.length} className="grid content-start gap-2 disabled:opacity-50">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                className="accent-accent"
                checked={data.auto.enabled}
                onChange={(e) => commitAuto({ enabled: e.target.checked })}
              />
              Automatische Skizze aus OpenStreetMap
            </label>
            <label className="grid gap-0.5 text-sm">
              <span className="flex justify-between font-semibold">
                Rauheit <output className="font-normal text-muted">{data.auto.roughness.toFixed(1)}</output>
              </span>
              <input type="range" min={0} max={3} step={0.1} value={data.auto.roughness} onChange={(e) => commitAuto({ roughness: Number(e.target.value) })} />
            </label>
            <span className="text-sm font-semibold">Detailgrad</span>
            <Segmented
              options={[
                ["1", "Hauptstraßen"],
                ["2", "Alle Straßen"],
                ["3", "Mit Wegen"],
              ]}
              value={String(data.auto.detail)}
              onChange={(v) => commitAuto({ detail: Number(v) as 1 | 2 | 3 })}
            />
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="accent-accent" checked={data.auto.buildings} onChange={(e) => commitAuto({ buildings: e.target.checked })} />
                Gebäude
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="accent-accent" checked={data.auto.labels} onChange={(e) => commitAuto({ labels: e.target.checked })} />
                Straßennamen
              </label>
            </div>
            {data.hidden.length > 0 && (
              <button type="button" className="justify-self-start text-sm text-accent underline" onClick={() => commit((d) => ({ ...d, hidden: [] }))}>
                {data.hidden.length} wegradierte Details wiederherstellen
              </button>
            )}
          </fieldset>

          <div className="grid content-start gap-2">
            {hasMap && (
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" className="accent-accent" checked={showTemplate} onChange={(e) => setShowTemplate(e.target.checked)} />
                Vorlage (echte Karte) einblenden
              </label>
            )}
            <span className="text-sm font-semibold">Papier</span>
            <Segmented
              options={[
                ["white", "Weiß"],
                ["parchment", "Pergament"],
              ]}
              value={data.paper}
              onChange={(v) => {
                setData((d) => ({ ...d, paper: v as MapData["paper"] }));
                setDirty(true);
              }}
            />
            <div className="mt-1 flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={save} disabled={!!busy || !dirty}>
                {dirty ? "Karte speichern" : "Gespeichert"}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setPhase("locate")}>
                Anderen Ort wählen
              </button>
              {initial && (
                <button type="button" className="btn btn-danger" onClick={remove}>
                  Karte entfernen
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {status && (
        <p
          role={status.kind === "error" ? "alert" : "status"}
          className={`m-0 rounded-lg px-3 py-2 text-sm ${
            status.kind === "error" ? "bg-danger-soft text-danger" : status.kind === "ok" ? "bg-ok-soft text-ok" : "bg-accent-soft text-ink"
          }`}
        >
          {status.text}
        </p>
      )}
      {drawing && (
        <p className="m-0 text-xs text-muted">
          Tipp: Mit „Text“ auf eine Straße tippen schlägt ihren Namen vor. Der Radierer entfernt auch einzelne Häuser oder Wege der
          automatischen Skizze.
        </p>
      )}
    </div>
  );

  function commitAuto(patch: Partial<MapData["auto"]>) {
    setData((d) => ({ ...d, auto: { ...d.auto, ...patch } }));
    setDirty(true);
  }
}

function moveItem(it: Item, dx: number, dy: number): Item {
  switch (it.t) {
    case "stroke":
      return { ...it, pts: it.pts.map(([x, y, p]) => [x + dx, y + dy, p]) };
    case "arrow":
      return { ...it, x1: it.x1 + dx, y1: it.y1 + dy, x2: it.x2 + dx, y2: it.y2 + dy };
    default:
      return { ...it, x: it.x + dx, y: it.y + dy };
  }
}
