"use client";

import { useId, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import SketchEditor from "@/components/SketchEditor";
import { useT } from "@/i18n/client";
import { useInlineConfirm } from "@/components/InlineConfirm";
import type { BlockType } from "@/db/schema";
import type { SketchSettings } from "@/lib/sketch";
import type { MapData } from "@/lib/mapsketch";

const MapSketch = dynamic(() => import("@/components/MapSketch/MapSketch"), {
  ssr: false,
  loading: () => <MapLoading />,
});

function MapLoading() {
  const t = useT();
  return <p className="text-sm text-muted">{t.map.loading}</p>;
}

export type EditorBlock =
  | { id: number; type: "text"; text: string }
  | { id: number; type: "image"; originalUrl: string | null; photoUrl: string | null; settings: SketchSettings }
  | { id: number; type: "map"; map: MapData | null; mapUrl: string | null };

const ICONS: Record<BlockType, string> = { text: "✎", image: "🖼", map: "🗺" };
const TYPES: BlockType[] = ["text", "image", "map"];

export default function BlockEditor({
  hintId,
  blocks,
  defaultSettings,
}: {
  hintId: number;
  blocks: EditorBlock[];
  defaultSettings: SketchSettings;
}) {
  const t = useT();
  const [items, setItems] = useState(blocks);
  const [synced, setSynced] = useState(blocks);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<number>>(() => new Set());
  const [busy, startBusy] = useTransition();
  // Feste ID für dnd-kit, sonst passen die aria-IDs von Server und Browser nicht zusammen.
  const dndId = useId();

  // Neue Daten vom Server übernehmen (z. B. nach dem Sprachwechsel).
  if (blocks !== synced) {
    setSynced(blocks);
    setItems(blocks);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function saveOrder(next: EditorBlock[], before: EditorBlock[]) {
    setItems(next);
    setError(null);
    startBusy(async () => {
      const res = await fetch(`/api/hints/${hintId}/blocks`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ order: next.map((b) => b.id) }),
      });
      if (!res.ok) {
        setItems(before);
        setError(t.common.saveFailed);
      }
    });
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = items.findIndex((b) => b.id === active.id);
    const to = items.findIndex((b) => b.id === over.id);
    saveOrder(arrayMove(items, from, to), items);
  }

  function move(index: number, delta: -1 | 1) {
    const to = index + delta;
    if (to < 0 || to >= items.length) return;
    saveOrder(arrayMove(items, index, to), items);
  }

  function add(type: BlockType) {
    setMenuOpen(false);
    setError(null);
    startBusy(async () => {
      const res = await fetch(`/api/hints/${hintId}/blocks`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type }),
      });
      if (!res.ok) return setError(t.blocks.addFailed);
      const { block } = (await res.json()) as { block: { id: number } };
      const created: EditorBlock =
        type === "text"
          ? { id: block.id, type, text: "" }
          : type === "image"
            ? { id: block.id, type, originalUrl: null, photoUrl: null, settings: defaultSettings }
            : { id: block.id, type, map: null, mapUrl: null };
      setItems((list) => [...list, created]);
    });
  }

  async function remove(block: EditorBlock) {
    const res = await fetch(`/api/blocks/${block.id}`, { method: "DELETE" });
    if (res.ok) setItems((list) => list.filter((b) => b.id !== block.id));
    else setError(t.common.somethingWrong);
  }

  return (
    <section className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="label-caps m-0">{t.blocks.heading}</h2>
        {items.length > 1 && (
          <button
            type="button"
            className="text-sm text-accent underline underline-offset-4"
            onClick={() => setCollapsed(collapsed.size === items.length ? new Set() : new Set(items.map((b) => b.id)))}
          >
            {collapsed.size === items.length ? t.blocks.expandAll : t.blocks.collapseAll}
          </button>
        )}
      </div>

      {items.length === 0 && <p className="paper m-0 p-6 text-center text-muted">{t.blocks.empty}</p>}

      <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((b) => b.id)} strategy={verticalListSortingStrategy}>
          <ol className="grid gap-4">
            {items.map((b, i) => (
              <BlockCard
                key={b.id}
                block={b}
                index={i}
                count={items.length}
                collapsed={collapsed.has(b.id)}
                onToggle={() =>
                  setCollapsed((s) => {
                    const next = new Set(s);
                    if (!next.delete(b.id)) next.add(b.id);
                    return next;
                  })
                }
                onMove={(d) => move(i, d)}
                onRemove={() => remove(b)}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      {items.length > 1 && <p className="m-0 text-sm text-muted">{t.blocks.dragTip}</p>}

      <div className="relative justify-self-start">
        <button
          type="button"
          className="btn btn-primary"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          disabled={busy}
          onClick={() => setMenuOpen((o) => !o)}
        >
          {t.blocks.add}
        </button>
        {menuOpen && (
          <div role="menu" className="absolute left-0 z-20 mt-2 grid w-72 gap-1 rounded-xl border border-line bg-paper p-1.5 shadow-xl">
            {TYPES.map((type) => (
              <button
                key={type}
                type="button"
                role="menuitem"
                onClick={() => add(type)}
                className="flex items-start gap-3 rounded-lg p-2 text-left hover:bg-accent-soft"
              >
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-lg">
                  {ICONS[type]}
                </span>
                <span>
                  <span className="block font-semibold">{t.blocks.types[type]}</span>
                  <span className="block text-xs text-muted">{t.blocks.typeHints[type]}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="m-0 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

function BlockCard({
  block,
  index,
  count,
  collapsed,
  onToggle,
  onMove,
  onRemove,
}: {
  block: EditorBlock;
  index: number;
  count: number;
  collapsed: boolean;
  onToggle: () => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const t = useT();
  // Vorschau für den zugeklappten Zustand, wird von den Editoren aktuell gehalten.
  const [previewText, setPreviewText] = useState(block.type === "text" ? block.text : "");
  const [previewUrl, setPreviewUrl] = useState(
    block.type === "image" ? block.photoUrl : block.type === "map" ? block.mapUrl : null,
  );
  const fileUrl = (path: string | null) => (path ? `/api/files/${path}` : null);
  const [ask, confirmUi] = useInlineConfirm();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  const label = t.blocks.types[block.type];

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`paper grid gap-3 p-3 sm:p-4 ${isDragging ? "relative z-10 shadow-2xl" : ""}`}
    >
      <div className="flex items-center gap-2">
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          type="button"
          aria-label={t.blocks.move(label, index + 1)}
          className="grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-md text-xl text-muted hover:bg-panel active:cursor-grabbing"
        >
          ⠿
        </button>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          title={collapsed ? t.blocks.expand : t.blocks.collapse}
          className="label-caps flex flex-1 items-center gap-1.5 rounded-md py-1 text-left hover:text-ink"
        >
          <span aria-hidden className={`inline-block w-3 transition-transform ${collapsed ? "" : "rotate-90"}`}>
            ▸
          </span>
          <span aria-hidden>{ICONS[block.type]}</span>
          {label}
        </button>
        <button
          type="button"
          className="grid size-8 place-items-center rounded-md text-muted hover:bg-panel disabled:opacity-30"
          onClick={() => onMove(-1)}
          disabled={index === 0}
          aria-label={t.blocks.moveUp}
          title={t.blocks.moveUp}
        >
          ↑
        </button>
        <button
          type="button"
          className="grid size-8 place-items-center rounded-md text-muted hover:bg-panel disabled:opacity-30"
          onClick={() => onMove(1)}
          disabled={index === count - 1}
          aria-label={t.blocks.moveDown}
          title={t.blocks.moveDown}
        >
          ↓
        </button>
        <button
          type="button"
          className="grid size-8 place-items-center rounded-md text-danger hover:bg-danger-soft"
          onClick={() => ask(t.blocks.removeConfirm, onRemove)}
          aria-label={t.blocks.remove}
          title={t.blocks.remove}
        >
          ✕
        </button>
      </div>

      {confirmUi}

      {collapsed && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={t.blocks.expand}
          className="block max-h-[150px] overflow-hidden rounded-md text-left"
        >
          {block.type === "text" ? (
            previewText.trim() ? (
              <span className="line-clamp-5 whitespace-pre-line font-hand text-lg leading-snug">{previewText}</span>
            ) : (
              <em className="text-sm text-muted">{t.blocks.emptyPreview}</em>
            )
          ) : previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="" className="max-h-[150px] w-auto max-w-full rounded-sm bg-white object-contain shadow-sm" />
          ) : (
            <em className="text-sm text-muted">{t.blocks.emptyPreview}</em>
          )}
        </button>
      )}

      {/* Zugeklappt nur ausblenden, damit ungespeicherte Eingaben erhalten bleiben. */}
      <div className={collapsed ? "hidden" : "contents"}>
        {block.type === "text" && <TextBlock id={block.id} initialText={block.text} onChange={setPreviewText} />}
        {block.type === "image" && (
          <SketchEditor
            endpoint={`/api/blocks/${block.id}/photo`}
            originalUrl={block.originalUrl}
            initialSettings={block.settings}
            onSaved={(path) => setPreviewUrl(fileUrl(path))}
          />
        )}
        {block.type === "map" && (
          <MapSketch endpoint={`/api/blocks/${block.id}/map`} initial={block.map} onSaved={(path) => setPreviewUrl(fileUrl(path))} />
        )}
      </div>
    </li>
  );
}

function TextBlock({ id, initialText, onChange }: { id: number; initialText: string; onChange: (text: string) => void }) {
  const t = useT();
  const [text, setText] = useState(initialText);
  const [savedText, setSavedText] = useState(initialText);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  async function save() {
    if (text === savedText) return;
    setState("saving");
    const res = await fetch(`/api/blocks/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    }).catch(() => null);
    if (res?.ok) {
      setSavedText(text);
      setState("saved");
    } else setState("error");
  }

  return (
    <div className="grid gap-2">
      <textarea
        aria-label={t.blocks.types.text}
        className="field min-h-36 font-hand text-xl leading-snug"
        value={text}
        maxLength={5000}
        onChange={(e) => {
          setText(e.target.value);
          onChange(e.target.value);
          setState("idle");
        }}
        onBlur={save}
        placeholder={t.blocks.textPlaceholder}
      />
      <div className="flex items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={save} disabled={text === savedText || state === "saving"}>
          {t.blocks.saveText}
        </button>
        <span className="text-sm text-muted" aria-live="polite">
          {state === "saving" && t.common.saving}
          {state === "saved" && text === savedText && t.common.saved}
          {state === "error" && <span className="text-danger">{t.common.saveFailed}</span>}
          {text !== savedText && state !== "saving" && t.common.notSaved}
        </span>
      </div>
    </div>
  );
}
