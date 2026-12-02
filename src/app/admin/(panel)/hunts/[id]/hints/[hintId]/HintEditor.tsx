"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import SketchEditor from "@/components/SketchEditor";
import type { SketchSettings } from "@/lib/sketch";
import type { MapData } from "@/lib/mapsketch";

const MapSketch = dynamic(() => import("@/components/MapSketch/MapSketch"), {
  ssr: false,
  loading: () => <p className="text-sm text-muted">Lade Karte …</p>,
});

type Props = {
  hintId: number;
  initialText: string;
  originalUrl: string | null;
  initialSettings: SketchSettings;
  initialMap: MapData | null;
  hasMap: boolean;
};

export default function HintEditor({ hintId, initialText, originalUrl, initialSettings, initialMap, hasMap }: Props) {
  const router = useRouter();
  const [text, setText] = useState(initialText);
  const [savedText, setSavedText] = useState(initialText);
  const [textState, setTextState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [mapOpen, setMapOpen] = useState(hasMap);

  async function saveText() {
    if (text === savedText) return;
    setTextState("saving");
    const res = await fetch(`/api/hints/${hintId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (res.ok) {
      setSavedText(text);
      setTextState("saved");
      router.refresh();
    } else setTextState("error");
  }

  return (
    <div className="grid gap-8">
      <section className="grid gap-2">
        <label htmlFor="hint-text" className="label-caps">
          Text des Hinweises
        </label>
        <textarea
          id="hint-text"
          className="field min-h-36 font-hand text-xl leading-snug"
          value={text}
          maxLength={5000}
          onChange={(e) => {
            setText(e.target.value);
            setTextState("idle");
          }}
          onBlur={saveText}
          placeholder="Wo die alte Bank unter der Linde wartet, zählst du drei Latten vom Weg aus …"
        />
        <div className="flex items-center gap-3">
          <button type="button" className="btn btn-primary" onClick={saveText} disabled={text === savedText || textState === "saving"}>
            Text speichern
          </button>
          <span className="text-sm text-muted" aria-live="polite">
            {textState === "saving" && "Speichere …"}
            {textState === "saved" && text === savedText && "Gespeichert."}
            {textState === "error" && <span className="text-danger">Speichern fehlgeschlagen.</span>}
            {text !== savedText && textState !== "saving" && "Nicht gespeichert"}
          </span>
        </div>
      </section>

      <section className="grid gap-3">
        <h2 className="label-caps m-0">Foto im Skizzen-Stil</h2>
        <SketchEditor hintId={hintId} originalUrl={originalUrl} initialSettings={initialSettings} onSaved={() => router.refresh()} />
      </section>

      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="label-caps m-0">Karten-Skizze (optional)</h2>
          {!mapOpen && (
            <button type="button" className="btn btn-ghost" onClick={() => setMapOpen(true)}>
              + Karte hinzufügen
            </button>
          )}
        </div>
        {mapOpen ? (
          <MapSketch hintId={hintId} initial={initialMap} onSaved={() => router.refresh()} />
        ) : (
          <p className="m-0 text-sm text-muted">
            Such den Ort auf OpenStreetMap und mach daraus eine handgezeichnete Karte, automatisch oder zum Abpausen.
          </p>
        )}
      </section>
    </div>
  );
}
