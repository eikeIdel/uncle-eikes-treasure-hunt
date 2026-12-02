"use client";

import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_SETTINGS,
  PRESETS,
  SketchRenderer,
  canvasToBlob,
  loadImage,
  scaleToCanvas,
  type SketchSettings,
} from "@/lib/sketch";

type Props = {
  hintId: number;
  originalUrl: string | null;
  initialSettings: SketchSettings;
  onSaved: (photoPath: string | null) => void;
};

const SLIDERS: { key: keyof SketchSettings; label: string; min: number; max: number; step: number; fmt: (v: number) => string; hint?: string; inkOnly?: boolean }[] = [
  { key: "desat", label: "Entsättigung", min: 0, max: 100, step: 1, fmt: (v) => `${v} %`, hint: "100 % = schwarz-weiß, darunter bleiben blasse Farben." },
  { key: "ink", label: "Ink-Stärke", min: 0, max: 100, step: 1, fmt: (v) => `${v} %` },
  { key: "width", label: "Strichbreite", min: 1, max: 4, step: 0.1, fmt: (v) => `${v.toFixed(1)} px` },
  { key: "smooth", label: "Glätten", min: 0, max: 100, step: 1, fmt: (v) => `${v} %`, hint: "Gegen Bildrauschen: weniger Pünktchen, nur die wichtigen Kanten.", inkOnly: true },
  { key: "bright", label: "Helligkeit", min: -50, max: 50, step: 1, fmt: (v) => (v > 0 ? `+${v}` : `${v}`) },
  { key: "contrast", label: "Kontrast", min: -50, max: 50, step: 1, fmt: (v) => (v > 0 ? `+${v}` : `${v}`) },
];

const PAPERS = ["Weiß", "Pergament", "Kariert", "Liniert"] as const;

export default function SketchEditor({ hintId, originalUrl, initialSettings, onSaved }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<SketchRenderer | null>(null);
  const [settings, setSettings] = useState<SketchSettings>(initialSettings);
  const [hasImage, setHasImage] = useState(false);
  const [newOriginal, setNewOriginal] = useState<Blob | null>(null);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<{ kind: "info" | "error" | "ok"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);

  // Renderer anlegen und vorhandenes Original laden
  useEffect(() => {
    if (!canvasRef.current) return;
    try {
      rendererRef.current = new SketchRenderer(canvasRef.current);
    } catch (e) {
      // WebGL fehlt: Meldung nach dem Rendern anzeigen
      const text = (e as Error).message;
      queueMicrotask(() => setStatus({ kind: "error", text }));
      return;
    }
    if (originalUrl) {
      loadImage(originalUrl)
        .then((im) => {
          rendererRef.current?.setImage(im);
          setHasImage(true);
        })
        .catch((e) => setStatus({ kind: "error", text: e.message }));
    }
  }, [originalUrl]);

  useEffect(() => {
    if (!hasImage) return;
    const id = requestAnimationFrame(() => rendererRef.current?.render(settings, showOriginal));
    return () => cancelAnimationFrame(id);
  }, [settings, showOriginal, hasImage]);

  function update(patch: Partial<SketchSettings>) {
    setSettings((s) => ({ ...s, ...patch }));
    setDirty(true);
  }

  async function pickFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/") && file.type !== "") {
      setStatus({ kind: "error", text: "Das ist kein Bild. Bitte ein JPG, PNG oder HEIC-Foto wählen." });
      return;
    }
    try {
      const im = await loadImage(file);
      // Original verkleinert aufheben (spart Platz, reicht zum späteren Neu-Filtern)
      const original = await canvasToBlob(scaleToCanvas(im, 2000), "image/jpeg", 0.9);
      rendererRef.current?.setImage(im);
      setNewOriginal(original);
      setHasImage(true);
      setDirty(true);
      setStatus(null);
    } catch (e) {
      setStatus({ kind: "error", text: (e as Error).message });
    }
  }

  async function save() {
    const r = rendererRef.current;
    if (!r?.hasImage) return;
    setSaving(true);
    setStatus({ kind: "info", text: "Speichere Foto …" });
    try {
      const form = new FormData();
      form.append("filtered", await r.toBlob(settings), "skizze.jpg");
      if (newOriginal) form.append("original", newOriginal, "original.jpg");
      form.append("settings", JSON.stringify(settings));
      const res = await fetch(`/api/hints/${hintId}/photo`, { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Speichern fehlgeschlagen");
      setNewOriginal(null);
      setDirty(false);
      setStatus({ kind: "ok", text: "Foto gespeichert." });
      onSaved(json.photoPath);
    } catch (e) {
      setStatus({ kind: "error", text: (e as Error).message });
    } finally {
      setSaving(false);
      r.render(settings, showOriginal);
    }
  }

  async function remove() {
    if (!confirm("Foto von diesem Hinweis entfernen?")) return;
    const res = await fetch(`/api/hints/${hintId}/photo`, { method: "DELETE" });
    if (res.ok) {
      setHasImage(false);
      setNewOriginal(null);
      setDirty(false);
      setStatus(null);
      onSaved(null);
    }
  }

  const pencil = settings.mode === "pencil";

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="grid content-start gap-3">
        <div className={`taped ${hasImage ? "" : "hidden"}`}>
          <canvas
            ref={canvasRef}
            aria-label="Vorschau des gefilterten Fotos. Gedrückt halten zeigt das Original."
            className="touch-none select-none"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setShowOriginal(true);
            }}
            onPointerUp={() => setShowOriginal(false)}
            onPointerCancel={() => setShowOriginal(false)}
            onContextMenu={(e) => e.preventDefault()}
          />
          {showOriginal && (
            <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold">
              Original
            </span>
          )}
        </div>
        {!hasImage && (
          <div className="grid min-h-48 place-items-center rounded-lg border-2 border-dashed border-line bg-paper p-6 text-center text-muted">
            Noch kein Foto. Mach eins vom Versteck oder lade eins hoch.
          </div>
        )}
        {hasImage && <p className="m-0 text-center text-xs text-muted">Gedrückt halten zeigt das Original.</p>}
        <div className="flex flex-wrap gap-2">
          <label className="btn btn-ghost">
            📷 Foto aufnehmen
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
          </label>
          <label className="btn btn-ghost">
            Bild hochladen
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
          </label>
          {hasImage && (
            <button type="button" className="btn btn-danger" onClick={remove}>
              Foto entfernen
            </button>
          )}
        </div>
      </div>

      <div className={`grid content-start gap-4 rounded-xl border border-line bg-panel p-4 ${hasImage ? "" : "opacity-50"}`}>
        <fieldset disabled={!hasImage} className="grid gap-4">
          <div className="grid gap-2">
            <span className="label-caps">Vorlagen</span>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(PRESETS).map(([key, p]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => update(p.settings)}
                  className="rounded-full border border-line bg-paper px-3 py-1 text-sm font-semibold hover:border-accent"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-2">
            <span className="label-caps">Stil</span>
            <Segmented
              options={[
                ["ink", "Ink"],
                ["pencil", "Bleistift"],
              ]}
              value={settings.mode}
              onChange={(mode) => update({ mode: mode as SketchSettings["mode"] })}
            />
          </div>

          {SLIDERS.filter((s) => !(s.inkOnly && pencil)).map((s) => (
            <label key={s.key} className="grid gap-0.5">
              <span className="flex justify-between text-sm font-semibold">
                {s.key === "ink" && pencil ? "Strich-Dunkelheit" : s.label}
                <output className="font-normal tabular-nums text-muted">{s.fmt(settings[s.key] as number)}</output>
              </span>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={settings[s.key] as number}
                onChange={(e) => update({ [s.key]: Number(e.target.value) })}
              />
              {s.hint && <small className="text-xs text-muted">{s.hint}</small>}
            </label>
          ))}

          {!pencil && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={settings.order} onChange={(e) => update({ order: e.target.checked })} className="mt-1 accent-accent" />
              <span>
                Erst entsättigen, dann Ink
                <small className="block text-xs text-muted">Aus: Ink findet auch Farbkanten (z. B. rote Tür auf grüner Hecke).</small>
              </span>
            </label>
          )}

          <div className="grid gap-2">
            <span className="label-caps">Papier</span>
            <Segmented
              options={PAPERS.map((p, i) => [String(i), p] as [string, string])}
              value={String(settings.paper)}
              onChange={(v) => update({ paper: Number(v) as SketchSettings["paper"] })}
            />
            <label className="grid gap-0.5">
              <span className="flex justify-between text-sm font-semibold">
                Papier-Körnung <output className="font-normal tabular-nums text-muted">{settings.grain} %</output>
              </span>
              <input type="range" min={0} max={100} value={settings.grain} onChange={(e) => update({ grain: Number(e.target.value) })} />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary" onClick={save} disabled={!hasImage || saving || !dirty}>
              {saving ? "Speichere …" : dirty ? "Foto speichern" : "Gespeichert"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => update(DEFAULT_SETTINGS)}>
              Zurücksetzen
            </button>
          </div>
        </fieldset>
        {status && (
          <p
            role={status.kind === "error" ? "alert" : "status"}
            className={`m-0 rounded-lg px-3 py-2 text-sm ${
              status.kind === "error" ? "bg-danger-soft text-danger" : status.kind === "ok" ? "bg-ok-soft text-ok" : "text-muted"
            }`}
          >
            {status.text}
          </p>
        )}
      </div>
    </div>
  );
}

export function Segmented({
  options,
  value,
  onChange,
}: {
  options: [string, string][];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="grid gap-1 rounded-lg bg-[#e8e1d1] p-[3px]" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={`min-w-0 rounded-md px-1 py-1.5 text-[13px] font-semibold ${
            value === v ? "bg-paper text-ink shadow-sm" : "text-muted"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
