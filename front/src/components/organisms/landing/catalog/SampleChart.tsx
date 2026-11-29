import React from "react";
import { toFa, type ChartSample, type SampleTone } from "./catalog-data";

/**
 * The figure under every catalogue card.
 *
 * Deliberately *not* ApexCharts. Twenty-four instances of the real charting
 * library would be ~450 KB of JS and a first-paint stall inside a modal whose
 * whole point is to open instantly; and a chart the reader cannot hover is
 * decoration anyway. These are plain SVG and HTML, so they cost zero
 * JavaScript, render as part of the card, and still read as the real figure.
 *
 * Colour arrives as `--chart-*` / `--danger` through `TONES`, never as a hex
 * literal, so a sample repaints with the theme without a re-render — the one
 * thing ApexCharts cannot do, and the reason these exist at all.
 */

const TONES: Record<SampleTone, string> = {
  brand: "var(--chart-1)",
  danger: "var(--danger)",
  warn: "var(--chart-4)",
  success: "var(--chart-3)",
  info: "var(--chart-7)",
  violet: "var(--chart-5)",
  pink: "var(--chart-6)",
  slate: "var(--chart-8)",
  orange: "var(--chart-2)",
};

const tone = (value: SampleTone = "brand") => TONES[value];

/**
 * The five-step choropleth ramp the spatial pages actually use
 * (`components/charts/spatial/SpatialSeverityMap.tsx`), mirrored rather than
 * invented: a preview in a different palette would promise a map the product
 * does not draw. Mid-tone hues, so they read on either surface without a theme
 * axis — the same reason the province bars are literal.
 */
const RAMP = ["#10b981", "#84cc16", "#f59e0b", "#f97316", "#ef4444"] as const;

const heat = (share: number) => RAMP[Math.min(RAMP.length - 1, Math.max(0, Math.floor(share / 20)))];

// ─────────────────────────────────────────────────────────────────────────────
// Shared geometry for the two trend kinds
// ─────────────────────────────────────────────────────────────────────────────

const VIEW_W = 100;
const VIEW_H = 40;
const PAD_Y = 5;

type Point = [number, number];

function toPoints(values: number[], min: number, max: number): Point[] {
  const span = max - min || 1;
  const step = values.length > 1 ? VIEW_W / (values.length - 1) : 0;
  return values.map((value, index) => [
    index * step,
    VIEW_H - PAD_Y - ((value - min) / span) * (VIEW_H - PAD_Y * 2),
  ]);
}

/** Catmull-Rom → cubic bézier. Fixed tension; this is a figure, not a plot library. */
function smoothPath(points: Point[]): string {
  if (points.length < 2) return "";
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const t = 0.16;
    d += ` C ${p1[0] + (p2[0] - p0[0]) * t} ${p1[1] + (p2[1] - p0[1]) * t}, ${
      p2[0] - (p3[0] - p1[0]) * t
    } ${p2[1] - (p3[1] - p1[1]) * t}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

function SeriesLegend({ series }: { series: ReadonlyArray<{ name: string; tone: SampleTone }> }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5">
      {series.map((item) => (
        <span key={item.name} className="flex items-center gap-1 text-[8.5px] text-fg-faint">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: tone(item.tone) }}
            aria-hidden="true"
          />
          {item.name}
        </span>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// donut
// ─────────────────────────────────────────────────────────────────────────────

const RING_R = 34;
const RING_C = 2 * Math.PI * RING_R;

function Donut({ sample }: { sample: Extract<ChartSample, { kind: "donut" }> }) {
  let offset = 0;

  return (
    <div className="flex w-full items-center gap-3">
      <div className="relative h-[76px] w-[76px] shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="50"
            cy="50"
            r={RING_R}
            fill="none"
            stroke="var(--chart-grid)"
            strokeWidth="12"
          />
          {sample.items.map((item) => {
            const length = (item.share / 100) * RING_C;
            const dash = `${Math.max(length - 4, 0)} ${RING_C}`;
            const segment = (
              <circle
                key={item.label}
                cx="50"
                cy="50"
                r={RING_R}
                fill="none"
                stroke={tone(item.tone)}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={dash}
                strokeDashoffset={-offset}
              />
            );
            offset += length;
            return segment;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[13px] font-bold leading-none text-fg">{sample.center}</span>
          <span className="mt-1 text-[8.5px] leading-none text-fg-faint">{sample.centerLabel}</span>
        </div>
      </div>

      <ul className="min-w-0 flex-1 space-y-1.5">
        {sample.items.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5 text-[9px]">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ background: tone(item.tone) }}
              aria-hidden="true"
            />
            <span className="truncate text-fg-muted">{item.label}</span>
            <span className="ms-auto shrink-0 font-mono text-[9px] text-fg">
              {toFa(item.share)}٪
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// bars — vertical columns, optional category row
// ─────────────────────────────────────────────────────────────────────────────

function Bars({ sample }: { sample: Extract<ChartSample, { kind: "bars" }> }) {
  const max = Math.max(...sample.values);
  const base = tone(sample.tone);

  return (
    <div className="flex w-full flex-col justify-end">
      <div className="flex h-[64px] items-end gap-[3px]">
        {sample.values.map((value, index) => (
          <div
            key={index}
            className="flex-1 rounded-t-[3px]"
            style={{
              height: `${Math.max((value / max) * 100, 7)}%`,
              background: base,
              opacity: 0.5 + (value / max) * 0.5,
            }}
          />
        ))}
      </div>
      {sample.labels && (
        <div className="mt-1.5 flex gap-[3px]">
          {sample.labels.map((label) => (
            <span
              key={label}
              className="min-w-0 flex-1 truncate text-center text-[8px] leading-none text-fg-faint"
            >
              {label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// hbars — a ranking that happens to be drawn
// ─────────────────────────────────────────────────────────────────────────────

function HBars({ sample }: { sample: Extract<ChartSample, { kind: "hbars" }> }) {
  return (
    <ul className="w-full space-y-1.5">
      {sample.items.map((item) => (
        <li key={item.label} className="flex items-center gap-2 text-[9px]">
          <span className="w-14 shrink-0 truncate text-fg-muted">{item.label}</span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-hover">
            <span
              className="block h-full rounded-full"
              style={{
                width: `${item.width}%`,
                backgroundImage:
                  "linear-gradient(to left, var(--chart-1), color-mix(in oklab, var(--chart-1) 45%, transparent))",
              }}
            />
          </span>
          <span className="w-9 shrink-0 text-left font-mono text-[9px] text-fg" dir="ltr">
            {item.value}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// area / line
// ─────────────────────────────────────────────────────────────────────────────

function Trend({ sample }: { sample: Extract<ChartSample, { kind: "area" | "line" }> }) {
  const filled = sample.kind === "area";
  const all = sample.series.flatMap((entry) => entry.values);
  const min = Math.min(...all);
  const max = Math.max(...all);

  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className="h-[58px] w-full">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="none"
          className="h-full w-full"
          aria-hidden="true"
        >
          {[0.25, 0.5, 0.75].map((ratio) => (
            <line
              key={ratio}
              x1="0"
              x2={VIEW_W}
              y1={VIEW_H * ratio}
              y2={VIEW_H * ratio}
              stroke="var(--chart-grid)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {sample.series.map((entry) => {
            const line = smoothPath(toPoints(entry.values, min, max));
            const stroke = tone(entry.tone);
            return (
              <g key={entry.name}>
                {filled && (
                  <path
                    d={`${line} L ${VIEW_W} ${VIEW_H} L 0 ${VIEW_H} Z`}
                    fill={stroke}
                    opacity="0.16"
                  />
                )}
                <path
                  d={line}
                  fill="none"
                  stroke={stroke}
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </svg>
      </div>
      {sample.series.length > 1 && <SeriesLegend series={sample.series} />}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// heatmap — weekday × 3h, one HTML cell per bucket
// ─────────────────────────────────────────────────────────────────────────────

function Heatmap({ sample }: { sample: Extract<ChartSample, { kind: "heatmap" }> }) {
  return (
    <div className="flex w-full flex-col justify-center gap-[3px]">
      {sample.matrix.map((row, rowIndex) => (
        <div key={rowIndex} className="flex gap-[3px]">
          {row.map((value, columnIndex) => (
            <div
              key={columnIndex}
              className="h-[7px] flex-1 rounded-[2px]"
              style={{ background: "var(--danger)", opacity: 0.07 + value * 0.93 }}
            />
          ))}
        </div>
      ))}
      <div className="mt-0.5 flex justify-between text-[8px] leading-none text-fg-faint">
        {["۰–۳", "۶–۹", "۱۲–۱۵", "۱۸–۲۱"].map((bucket) => (
          <span key={bucket}>{bucket}</span>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// treemap — area is the share, so the biggest rectangle carries the label
// ─────────────────────────────────────────────────────────────────────────────

function Treemap({ sample }: { sample: Extract<ChartSample, { kind: "treemap" }> }) {
  const [head, ...rest] = sample.items;

  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className="flex h-[58px] w-full gap-[3px]">
        <div
          className="rounded-[4px]"
          style={{ width: `${head.share}%`, background: tone(head.tone), opacity: 0.92 }}
        />
        <div className="grid flex-1 grid-cols-2 gap-[3px]">
          {rest.map((item, index) => (
            <div
              key={item.label}
              className="rounded-[3px]"
              style={{ background: tone(item.tone), opacity: 0.75 - index * 0.13 }}
            />
          ))}
        </div>
      </div>
      <p className="truncate text-[8.5px] leading-none text-fg-faint">
        بزرگ‌ترین سهم: {head.label} — {toFa(head.share)}٪
      </p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// map — a choropleth plate beside the ranking it encodes
// ─────────────────────────────────────────────────────────────────────────────

/** Five adjacent plates. Abstract on purpose: a real basemap here would be a lie. */
const PLATES = [
  "M2 2 L22 4 L24 17 L4 19 Z",
  "M22 4 L44 2 L46 15 L24 17 Z",
  "M4 19 L24 17 L26 33 L6 37 Z",
  "M24 17 L46 15 L44 33 L26 33 Z",
  "M6 37 L26 33 L44 33 L40 42 L10 42 Z",
];

function MapSample({ sample }: { sample: Extract<ChartSample, { kind: "map" }> }) {
  return (
    <div className="flex w-full items-center gap-2.5">
      <svg viewBox="0 0 48 44" className="h-[68px] w-[46%] shrink-0" aria-hidden="true">
        {PLATES.map((plate, index) => (
          <path
            key={plate}
            d={plate}
            fill={heat(sample.zones[index]?.share ?? 0)}
            stroke="var(--surface-sunken)"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
        ))}
      </svg>

      <ul className="min-w-0 flex-1 space-y-1.5">
        {sample.zones.slice(0, 3).map((zone) => (
          <li key={zone.label} className="flex items-center gap-1.5 text-[8.5px]">
            <span className="w-12 shrink-0 truncate text-fg-muted">{zone.label}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-hover">
              <span
                className="block h-full rounded-full"
                style={{ width: `${zone.share}%`, background: heat(zone.share) }}
              />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// grouped — the same categories under two conditions
// ─────────────────────────────────────────────────────────────────────────────

function Grouped({ sample }: { sample: Extract<ChartSample, { kind: "grouped" }> }) {
  const max = Math.max(...sample.series.flatMap((entry) => entry.values));

  return (
    <div className="flex w-full flex-col gap-1">
      <SeriesLegend series={sample.series} />
      <div className="flex items-end justify-around gap-3">
        {sample.groups.map((group, groupIndex) => (
          <div key={group} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <div className="flex h-[48px] w-full items-end justify-center gap-[3px]">
              {sample.series.map((entry) => (
                <div
                  key={entry.name}
                  className="w-[7px] rounded-t-[2px]"
                  style={{
                    height: `${Math.max((entry.values[groupIndex] / max) * 100, 8)}%`,
                    background: tone(entry.tone),
                  }}
                />
              ))}
            </div>
            <span className="w-full truncate text-center text-[8px] leading-none text-fg-faint">
              {group}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Dispatch
// ─────────────────────────────────────────────────────────────────────────────

function Figure({ sample }: { sample: ChartSample }) {
  switch (sample.kind) {
    case "donut":
      return <Donut sample={sample} />;
    case "bars":
      return <Bars sample={sample} />;
    case "hbars":
      return <HBars sample={sample} />;
    case "area":
    case "line":
      return <Trend sample={sample} />;
    case "heatmap":
      return <Heatmap sample={sample} />;
    case "treemap":
      return <Treemap sample={sample} />;
    case "map":
      return <MapSample sample={sample} />;
    case "grouped":
      return <Grouped sample={sample} />;
    default:
      return null;
  }
}

export function SampleChart({ sample }: { sample: ChartSample }) {
  return (
    <div className="flex h-[104px] items-center overflow-hidden rounded-xl border border-line bg-surface-sunken/50 px-3 py-2.5">
      <Figure sample={sample} />
    </div>
  );
}
