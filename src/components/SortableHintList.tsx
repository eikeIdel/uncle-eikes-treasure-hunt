"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useT } from "@/i18n/client";

export type HintCard = {
  id: number;
  position: number;
  title: string | null;
  text: string;
  isLast: boolean;
  thumb: string | null;
};

export default function SortableHintList({ huntId, hints }: { huntId: number; hints: HintCard[] }) {
  const t = useT();
  const router = useRouter();
  const [items, setItems] = useState(hints);
  const [synced, setSynced] = useState(hints);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  // Feste ID für dnd-kit, sonst passen die aria-IDs von Server und Browser nicht zusammen.
  const dndId = useId();

  // Neue Daten vom Server übernehmen (z. B. nach dem Speichern).
  if (hints !== synced) {
    setSynced(hints);
    setItems(hints);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = items.findIndex((i) => i.id === active.id);
    const to = items.findIndex((i) => i.id === over.id);
    const next = arrayMove(items, from, to);
    setItems(next);
    setError(null);
    startSaving(async () => {
      const res = await fetch(`/api/hunts/${huntId}/reorder`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ order: next.map((i) => i.id) }),
      });
      if (!res.ok) {
        setError(t.admin.orderFailed);
        setItems(hints);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="grid gap-2">
      <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ol className="grid gap-3">
            {items.map((h, i) => (
              <SortableCard key={h.id} hint={h} index={i} huntId={huntId} isLast={i === items.length - 1} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <p className="min-h-5 text-sm text-muted" aria-live="polite">
        {saving ? t.admin.savingOrder : ""}
      </p>
      {error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function SortableCard({
  hint,
  index,
  huntId,
  isLast,
}: {
  hint: HintCard;
  index: number;
  huntId: number;
  isLast: boolean;
}) {
  const t = useT();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: hint.id,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`paper flex items-stretch gap-3 p-3 ${isDragging ? "relative z-10 rotate-1 shadow-2xl" : ""}`}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        type="button"
        aria-label={t.admin.moveHint(index + 1)}
        className="grid w-8 shrink-0 cursor-grab touch-none place-items-center rounded-md text-xl text-muted hover:bg-panel active:cursor-grabbing"
      >
        ⠿
      </button>
      <Link href={`/admin/hunts/${huntId}/hints/${hint.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-ink font-title text-2xl font-bold">
          {index + 1}
        </span>
        <span className="min-w-0 flex-1">
          {hint.title && <span className="block truncate font-title text-2xl font-bold leading-tight">{hint.title}</span>}
          <span className="line-clamp-2 font-hand text-lg leading-snug">
            {hint.text.trim() || <em className="text-muted">{t.admin.noText}</em>}
          </span>
          {isLast && (
            <span className="mt-1 inline-block rounded-full bg-ok-soft px-2 py-0.5 text-xs font-semibold text-ok">
              {t.admin.lastHintBadge}
            </span>
          )}
        </span>
        {hint.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/files/${hint.thumb}`}
            alt=""
            className="h-16 w-20 shrink-0 rounded-sm bg-white object-cover shadow-sm sm:h-20 sm:w-28"
          />
        ) : (
          <span className="grid h-16 w-20 shrink-0 place-items-center rounded-sm border border-dashed border-line text-xs text-muted sm:h-20 sm:w-28">
            {t.admin.noImage}
          </span>
        )}
      </Link>
    </li>
  );
}
