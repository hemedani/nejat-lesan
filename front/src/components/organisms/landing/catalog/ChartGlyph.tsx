import React from "react";
import type { ChartKind } from "./catalog-data";

/**
 * A 24×24 mark for each chart family.
 *
 * These are not previews of the data — they say "this one is a donut, that one
 * is a heatmap", which is the only thing a reader needs before opening it. All
 * strokes are `currentColor`, so the parent's `text-tint-fg` colours them and
 * the theme switch needs no re-render.
 */

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function Donut() {
  return (
    <>
      <circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" strokeWidth="2.6" opacity="0.25" />
      <path d="M12 4.8A7.2 7.2 0 0 1 19.2 12" {...STROKE} strokeWidth="2.6" />
    </>
  );
}

function Bars() {
  return (
    <g fill="currentColor">
      <rect x="4" y="13" width="3" height="6" rx="1" opacity="0.45" />
      <rect x="8.6" y="8.5" width="3" height="10.5" rx="1" opacity="0.75" />
      <rect x="13.2" y="11" width="3" height="8" rx="1" opacity="0.55" />
      <rect x="17.8" y="5.5" width="3" height="13.5" rx="1" />
    </g>
  );
}

function HBars() {
  return (
    <g fill="currentColor">
      <rect x="4" y="5" width="15.5" height="3" rx="1" />
      <rect x="4" y="9.7" width="10.5" height="3" rx="1" opacity="0.6" />
      <rect x="4" y="14.4" width="13" height="3" rx="1" opacity="0.75" />
      <rect x="4" y="19.1" width="7.5" height="3" rx="1" opacity="0.45" />
    </g>
  );
}

function Area() {
  return (
    <>
      <path d="M3.5 16.5 8 12.2l3.8 2.2 4-4.6 4.7-2" {...STROKE} />
      <path
        d="M3.5 16.5 8 12.2l3.8 2.2 4-4.6 4.7-2V20H3.5Z"
        fill="currentColor"
        opacity="0.18"
      />
    </>
  );
}

function Line() {
  return (
    <>
      <path d="M3.5 17 8 12l4 2.6 4.2-5L20.5 6" {...STROKE} />
      <g fill="currentColor">
        <circle cx="8" cy="12" r="1.5" />
        <circle cx="16.2" cy="9.6" r="1.5" />
        <circle cx="20.5" cy="6" r="1.5" />
      </g>
    </>
  );
}

function Heatmap() {
  const cells = [
    [4, 4, 0.2],
    [9.6, 4, 0.45],
    [15.2, 4, 0.75],
    [4, 9.6, 0.3],
    [9.6, 9.6, 1],
    [15.2, 9.6, 0.55],
    [4, 15.2, 0.15],
    [9.6, 15.2, 0.35],
    [15.2, 15.2, 0.6],
  ] as const;

  return (
    <g fill="currentColor">
      {cells.map(([x, y, opacity]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="4.8" height="4.8" rx="1.2" opacity={opacity} />
      ))}
    </g>
  );
}

function Treemap() {
  return (
    <g fill="currentColor">
      <rect x="4" y="4" width="9" height="16" rx="1.5" opacity="0.85" />
      <rect x="14.4" y="4" width="5.6" height="9.4" rx="1.5" opacity="0.5" />
      <rect x="14.4" y="14.8" width="5.6" height="5.2" rx="1.5" opacity="0.28" />
    </g>
  );
}

function Map() {
  return (
    <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M9.2 4.6 3.8 6.6v12.8l5.4-2 5.6 2 5.4-2V4.6l-5.4 2-5.6-2Z" opacity="0.55" />
      <path d="M9.2 4.6v12.8M14.8 6.6v12.8" opacity="0.35" />
      <circle cx="12" cy="11" r="1.6" fill="currentColor" stroke="none" />
    </g>
  );
}

function Grouped() {
  return (
    <g fill="currentColor">
      <rect x="4.4" y="12" width="2.9" height="7" rx="1" opacity="0.4" />
      <rect x="8" y="8" width="2.9" height="11" rx="1" />
      <rect x="12.6" y="13.5" width="2.9" height="5.5" rx="1" opacity="0.4" />
      <rect x="16.2" y="10" width="2.9" height="9" rx="1" />
    </g>
  );
}

const GLYPHS: Record<ChartKind, () => React.ReactElement> = {
  donut: Donut,
  bars: Bars,
  hbars: HBars,
  area: Area,
  line: Line,
  heatmap: Heatmap,
  treemap: Treemap,
  map: Map,
  grouped: Grouped,
};

export function ChartGlyph({ kind }: { kind: ChartKind }) {
  const Mark = GLYPHS[kind];
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
      <Mark />
    </svg>
  );
}
