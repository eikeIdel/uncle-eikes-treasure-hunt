"use client";

import { memo, useMemo } from "react";
import rough from "roughjs";
import { getStroke } from "perfect-freehand";
import type { Options as RoughOptions } from "roughjs/bin/core";
import { streetLabels, visibleFeature, type AutoSettings, type Feature, type Item } from "@/lib/mapsketch";

export const INK = "#2b2a27";
export const TARGET = "#a3271b";
export const HAND_FONT = "'Patrick Hand', 'Comic Sans MS', cursive";
const LABEL_SIZE = 17;

const gen = rough.generator();

type PathInfo = { d: string; stroke: string; strokeWidth: number; fill?: string };

function paths(drawable: ReturnType<typeof gen.line>): PathInfo[] {
  return gen.toPaths(drawable);
}

function Paths({ list, opacity }: { list: PathInfo[]; opacity?: number }) {
  return (
    <>
      {list.map((p, i) => (
        <path
          key={i}
          d={p.d}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          fill={p.fill ?? "none"}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={opacity}
        />
      ))}
    </>
  );
}

function styleFor(f: Feature, roughness: number, seed: number): RoughOptions {
  const base: RoughOptions = { roughness, seed, bowing: 1.2, preserveVertices: false };
  switch (f.kind) {
    case "major":
      return { ...base, stroke: INK, strokeWidth: 3.4 };
    case "road":
      return { ...base, stroke: "#4a4640", strokeWidth: 2 };
    case "path":
      return { ...base, stroke: "#6d675b", strokeWidth: 1.2, strokeLineDash: [6, 5] };
    case "rail":
      return { ...base, stroke: "#4a4640", strokeWidth: 1.6, strokeLineDash: [10, 4] };
    case "waterway":
      return { ...base, stroke: "#3d6f9e", strokeWidth: 2.2 };
    case "water":
      return { ...base, stroke: "#3d6f9e", strokeWidth: 1.4, fill: "#8fb5d8", fillStyle: "hachure", hachureGap: 7, fillWeight: 1 };
    case "green":
      return { ...base, stroke: "#5f8a4a", strokeWidth: 1, fill: "#86a96f", fillStyle: "hachure", hachureGap: 9, hachureAngle: 60, fillWeight: 0.9 };
    case "building":
      return { ...base, stroke: "#6f685d", strokeWidth: 1.1, fill: "#b9b1a3", fillStyle: "hachure", hachureGap: 5, hachureAngle: -41, fillWeight: 0.7 };
  }
}

/** Automatische Skizze aus den OSM-Daten, gezeichnet mit Rough.js. */
export const AutoLayer = memo(function AutoLayer({
  features,
  auto,
  hidden,
}: {
  features: Feature[];
  auto: AutoSettings;
  hidden: number[];
}) {
  const hiddenSet = useMemo(() => new Set(hidden), [hidden]);
  const drawn = useMemo(() => {
    const out: { key: number; name?: string; kind: string; list: PathInfo[] }[] = [];
    features.forEach((f, i) => {
      if (hiddenSet.has(i) || !visibleFeature(f, auto)) return;
      const opts = styleFor(f, auto.roughness, i + 1);
      const pts = f.pts as [number, number][];
      const d = f.closed && pts.length > 2 ? gen.polygon(pts, opts) : gen.linearPath(pts, opts);
      out.push({ key: i, name: f.name, kind: f.kind, list: paths(d) });
    });
    return out;
  }, [features, auto, hiddenSet]);

  const labels = useMemo(
    () => (auto.labels ? streetLabels(features, auto, hiddenSet, LABEL_SIZE) : []),
    [features, auto, hiddenSet],
  );

  return (
    <g data-layer="auto">
      {drawn.map((d) => (
        <g key={d.key} data-kind={d.kind} data-name={d.name}>
          <Paths list={d.list} />
        </g>
      ))}
      {labels.map((l, i) => (
        <g key={l.name}>
          <path id={`street-${i}`} d={l.d} fill="none" stroke="none" />
          <text
            fontFamily={HAND_FONT}
            fontSize={LABEL_SIZE}
            fill={INK}
            stroke="#fbf8f1"
            strokeWidth={4}
            paintOrder="stroke"
            dy={-5}
          >
            <textPath href={`#street-${i}`} startOffset="50%" textAnchor="middle">
              {l.name}
            </textPath>
          </text>
        </g>
      ))}
    </g>
  );
});

function strokePath(pts: [number, number, number][], size: number) {
  const outline = getStroke(pts, { size, thinning: 0.45, smoothing: 0.55, streamline: 0.45, simulatePressure: pts.every((p) => p[2] === 0.5) });
  if (!outline.length) return "";
  const d = outline.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0.toFixed(1), y0.toFixed(1), ((x0 + x1) / 2).toFixed(1), ((y0 + y1) / 2).toFixed(1));
      return acc;
    },
    ["M", ...outline[0].map((n) => n.toFixed(1)), "Q"],
  );
  return d.join(" ") + " Z";
}

function seedOf(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 100000 || 1;
}

export const ItemView = memo(function ItemView({ item, selected }: { item: Item; selected?: boolean }) {
  switch (item.t) {
    case "stroke":
      return <path d={strokePath(item.pts, item.size)} fill={INK} />;
    case "text":
      return (
        <text
          x={item.x}
          y={item.y}
          transform={`rotate(${item.rot} ${item.x} ${item.y})`}
          fontFamily={HAND_FONT}
          fontSize={item.size}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={INK}
          stroke="#fbf8f1"
          strokeWidth={item.size / 4}
          paintOrder="stroke"
          style={selected ? { outline: "1px dashed #2f5d8a" } : undefined}
        >
          {item.text}
        </text>
      );
    case "x": {
      const s = item.size / 2;
      const o = { roughness: 1.4, seed: seedOf(item.id), stroke: TARGET, strokeWidth: 4.5 };
      return (
        <g>
          <Paths list={[...paths(gen.line(item.x - s, item.y - s, item.x + s, item.y + s, o)), ...paths(gen.line(item.x - s, item.y + s, item.x + s, item.y - s, { ...o, seed: o.seed + 1 }))]} />
        </g>
      );
    }
    case "arrow": {
      const { x1, y1, x2, y2 } = item;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const head = Math.min(26, Math.hypot(x2 - x1, y2 - y1) * 0.4);
      const o = { roughness: 1.1, seed: seedOf(item.id), stroke: INK, strokeWidth: 2.6, bowing: 2 };
      const hx1 = x2 - head * Math.cos(ang - 0.45);
      const hy1 = y2 - head * Math.sin(ang - 0.45);
      const hx2 = x2 - head * Math.cos(ang + 0.45);
      const hy2 = y2 - head * Math.sin(ang + 0.45);
      return (
        <g>
          <Paths
            list={[
              ...paths(gen.line(x1, y1, x2, y2, o)),
              ...paths(gen.line(x2, y2, hx1, hy1, { ...o, seed: o.seed + 1, bowing: 0.5 })),
              ...paths(gen.line(x2, y2, hx2, hy2, { ...o, seed: o.seed + 2, bowing: 0.5 })),
            ]}
          />
        </g>
      );
    }
  }
});

/** Leichter Rahmen um die Skizze, wie mit der Hand gezogen. */
export const Frame = memo(function Frame({ w, h }: { w: number; h: number }) {
  const list = useMemo(
    () => paths(gen.rectangle(8, 8, w - 16, h - 16, { roughness: 1.3, seed: 7, stroke: INK, strokeWidth: 2.2 })),
    [w, h],
  );
  return <Paths list={list} />;
});
