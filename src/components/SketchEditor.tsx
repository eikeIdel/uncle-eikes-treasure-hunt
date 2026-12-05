"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { useInlineConfirm } from "./InlineConfirm";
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
  /** API-Adresse des Bild-Details, z. B. `/api/blocks/7/photo`. */
  endpoint: string;
  originalUrl: string | null;
  initialSettings: SketchSettings;
  onSaved: (photoPath: string | null) => void;
};

type SliderKey = "desat" | "ink" | "width" | "smooth" | "bright" | "contrast";
const SLIDERS: { key: SliderKey; min: number; max: number; step: number; fmt: (v: number) => string; hint?: "desatHint" | "smoothHint"; inkOnly?: boolean }[] = [
  { key: "desat", min: 0, max: 100, step: 1, fmt: (v) => `${v} %`, hint: "desatHint" },
  { key: "ink", min: 0, max: 100, step: 1, fmt: (v) => `${v} %` },
  { key: "width", min: 1, max: 4, step: 0.1, fmt: (v) => `${v.toFixed(1)} px` },
  { key: "smooth", min: 0, max: 100, step: 1, fmt: (v) => `${v} %`, hint: "smoothHint", inkOnly: true },
  { key: "bright", min: -50, max: 50, step: 1, fmt: (v) => (v > 0 ? `+${v}` : `${v}`) },
  { key: "contrast", min: -50, max: 50, step: 1, fmt: (v) => (v > 0 ? `+${v}` : `${v}`) },
];

/** Bild-Adresse aus einem Drag aus einem anderen Browserfenster (uri-list oder HTML mit <img>). */
function droppedImageUrl(dt: DataTransfer): string | null {
  const html = dt.getData("text/html");
  if (html) {
    const src = new DOMParser().parseFromString(html, "text/html").querySelector("img")?.getAttribute("src");
    if (src) return src;
  }
  const uri = dt
    .getData("text/uri-list")
    .split(/\r?\n/)
    .find((l) => l && !l.startsWith("#"));
  return uri || dt.getData("text/plain").trim() || null;
}

export default function SketchEditor({ endpoint, originalUrl, initialSettings, onSaved }: Props) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<SketchRenderer | null>(null);
  // Das geladene Bild bleibt hier, damit es nach einem Verlust der WebGL-Fläche neu gesetzt werden kann.
  const sourceRef = useRef<HTMLImageElement | null>(null);
  const [settings, setSettings] = useState<SketchSettings>(initialSettings);
  const [hasImage, setHasImage] = useState(false);
  const [newOriginal, setNewOriginal] = useState<Blob | null>(null);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<{ kind: "info" | "error" | "ok"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [glEpoch, setGlEpoch] = useState(0);
  const [ask, confirmUi] = useInlineConfirm();

  // Renderer anlegen und vorhandenes Original laden
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      rendererRef.current = new SketchRenderer(canvas);
    } catch {
      // WebGL fehlt: Meldung nach dem Rendern anzeigen
      queueMicrotask(() => setStatus({ kind: "error", text: t.sketch.noWebgl }));
      return;
    }
    if (originalUrl) {
      loadImage(originalUrl)
        .then((im) => {
          sourceRef.current = im;
          rendererRef.current?.setImage(im);
          setHasImage(true);
        })
        .catch(() => setStatus({ kind: "error", text: t.sketch.cannotOpen }));
    }

    // Handys nehmen Seiten im Hintergrund (z. B. während die Kamera-App offen ist) gern die
    // WebGL-Fläche weg. Dann alles neu aufbauen, statt ein leeres Bild zu zeigen.
    const onLost = (e: Event) => e.preventDefault();
    const onRestored = () => {
      try {
        rendererRef.current = new SketchRenderer(canvas);
        if (sourceRef.current) rendererRef.current.setImage(sourceRef.current);
        setGlEpoch((n) => n + 1);
      } catch {
        setStatus({ kind: "error", text: t.sketch.noWebgl });
      }
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    return () => {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originalUrl]);

  useEffect(() => {
    if (!hasImage) return;
    const id = requestAnimationFrame(() => rendererRef.current?.render(settings, showOriginal));
    return () => cancelAnimationFrame(id);
  }, [settings, showOriginal, hasImage, glEpoch]);

  function update(patch: Partial<SketchSettings>) {
    setSettings((s) => ({ ...s, ...patch }));
    setDirty(true);
  }

  async function pickFile(file: Blob | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/") && file.type !== "") {
      setStatus({ kind: "error", text: t.sketch.notAnImage });
      return;
    }
    let im: HTMLImageElement;
    try {
      im = await loadImage(file);
    } catch {
      setStatus({ kind: "error", text: t.sketch.cannotOpen });
      return;
    }
    // Original verkleinert aufheben (spart Platz, reicht zum späteren Neu-Filtern)
    const original = await canvasToBlob(scaleToCanvas(im, 2000), "image/jpeg", 0.9);
    sourceRef.current = im;
    rendererRef.current?.setImage(im);
    setNewOriginal(original);
    setHasImage(true);
    setDirty(true);
    setStatus(null);
  }

  async function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = [...e.dataTransfer.files].find((f) => f.type.startsWith("image/"));
    if (file) return pickFile(file);
    const url = droppedImageUrl(e.dataTransfer);
    if (!url) return setStatus({ kind: "error", text: t.sketch.dropFailed });
    setStatus({ kind: "info", text: t.sketch.dropLoading });
    try {
      let blob: Blob;
      if (url.startsWith("data:") || url.startsWith("blob:")) {
        blob = await (await fetch(url)).blob();
      } else {
        // Fremde Server erlauben das Laden per Skript meist nicht, deshalb holt der eigene Server das Bild.
        const res = await fetch("/api/fetch-image", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ url }),
        });
        if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "");
        blob = await res.blob();
      }
      await pickFile(blob);
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message || t.sketch.dropFailed });
    }
  }

  async function save() {
    const r = rendererRef.current;
    if (!r?.hasImage) return;
    setSaving(true);
    setStatus({ kind: "info", text: t.sketch.savingPhoto });
    try {
      const form = new FormData();
      form.append("filtered", await r.toBlob(settings), "skizze.jpg");
      if (newOriginal) form.append("original", newOriginal, "original.jpg");
      form.append("settings", JSON.stringify(settings));
      const res = await fetch(endpoint, { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? t.common.saveFailed);
      setNewOriginal(null);
      setDirty(false);
      setStatus({ kind: "ok", text: t.sketch.photoSaved });
      onSaved(json.photoPath);
    } catch (e) {
      setStatus({ kind: "error", text: (e as Error).message });
    } finally {
      setSaving(false);
      r.render(settings, showOriginal);
    }
  }

  async function remove() {
    const res = await fetch(endpoint, { method: "DELETE" });
    if (res.ok) {
      sourceRef.current = null;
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
      <div
        className={`relative grid content-start gap-3 rounded-lg ${dragOver ? "outline-2 outline-offset-4 outline-dashed outline-accent" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDragOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false);
        }}
        onDrop={onDrop}
      >
        {dragOver && (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-lg bg-accent-soft/80 font-title text-3xl font-bold text-accent">
            {t.sketch.dropHere}
          </div>
        )}
        <div className={`taped ${hasImage ? "" : "hidden"}`}>
          <canvas
            ref={canvasRef}
            aria-label={t.sketch.canvasAria}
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
              {t.sketch.original}
            </span>
          )}
        </div>
        {!hasImage && (
          <div className="grid min-h-48 place-items-center rounded-lg border-2 border-dashed border-line bg-paper p-6 text-center text-muted">
            <span>
              {t.sketch.noPhoto}
              <small className="mt-1 block text-xs">{t.sketch.dropHint}</small>
            </span>
          </div>
        )}
        {hasImage && <p className="m-0 text-center text-xs text-muted">{t.sketch.holdForOriginal}</p>}
        <div className="flex flex-wrap gap-2">
          <label className="btn btn-ghost">
            {t.sketch.takePhoto}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                pickFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <label className="btn btn-ghost">
            {t.sketch.upload}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                pickFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {hasImage && (
            <button type="button" className="btn btn-danger" onClick={() => ask(t.sketch.removeConfirm, remove)}>
              {t.sketch.removePhoto}
            </button>
          )}
        </div>
        {confirmUi}
      </div>

      <div className={`grid content-start gap-4 rounded-xl border border-line bg-panel p-4 ${hasImage ? "" : "opacity-50"}`}>
        <fieldset disabled={!hasImage} className="grid gap-4">
          <div className="grid gap-2">
            <span className="label-caps">{t.sketch.presetsLabel}</span>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(PRESETS).map(([key, p]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => update(p.settings)}
                  className="rounded-full border border-line bg-paper px-3 py-1 text-sm font-semibold hover:border-accent"
                >
                  {t.sketch.presets[key] ?? p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-2">
            <span className="label-caps">{t.sketch.style}</span>
            <Segmented
              options={[
                ["ink", t.sketch.ink],
                ["pencil", t.sketch.pencil],
              ]}
              value={settings.mode}
              onChange={(mode) => update({ mode: mode as SketchSettings["mode"] })}
            />
          </div>

          {SLIDERS.filter((s) => !(s.inkOnly && pencil)).map((s) => (
            <label key={s.key} className="grid gap-0.5">
              <span className="flex justify-between text-sm font-semibold">
                {s.key === "ink" && pencil ? t.sketch.sliders.inkPencil : t.sketch.sliders[s.key]}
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
              {s.hint && <small className="text-xs text-muted">{t.sketch[s.hint]}</small>}
            </label>
          ))}

          {!pencil && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={settings.order} onChange={(e) => update({ order: e.target.checked })} className="mt-1 accent-accent" />
              <span>
                {t.sketch.order}
                <small className="block text-xs text-muted">{t.sketch.orderHint}</small>
              </span>
            </label>
          )}

          <div className="grid gap-2">
            <span className="label-caps">{t.sketch.paper}</span>
            <Segmented
              options={t.sketch.papers.map((p, i) => [String(i), p] as [string, string])}
              value={String(settings.paper)}
              onChange={(v) => update({ paper: Number(v) as SketchSettings["paper"] })}
            />
            <label className="grid gap-0.5">
              <span className="flex justify-between text-sm font-semibold">
                {t.sketch.grain} <output className="font-normal tabular-nums text-muted">{settings.grain} %</output>
              </span>
              <input type="range" min={0} max={100} value={settings.grain} onChange={(e) => update({ grain: Number(e.target.value) })} />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary" onClick={save} disabled={!hasImage || saving || !dirty}>
              {saving ? t.common.saving : dirty ? t.sketch.savePhoto : t.common.savedShort}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => update(DEFAULT_SETTINGS)}>
              {t.common.reset}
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
