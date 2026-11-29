"use client";

import { useId } from "react";

/**
 * A symbolic city, drawn once and reused three times.
 *
 * This is *not* a map. There is no tile server, no Leaflet, no projection code
 * at runtime and nothing to pan — it is an illustration of what the product's
 * map looks like, and it exists because the alternative was three paragraphs of
 * prose where a picture belonged.
 *
 * The district shapes are real: they are the eight municipal zones of قم from
 * the `city_zone` collection, projected once at authoring time, simplified to
 * ~170 points and pasted in as static path data. Real boundaries beat invented
 * ones because they are irregular in the way cities are irregular — the hand
 * drawn hexagons this replaced read as a chart, not a place.
 *
 * Constraints, in order:
 *
 * 1. **Zero JavaScript at rest.** Pure SVG; the only motion is two CSS
 *    keyframes (`atlasPulse`, `atlasDash`) that respect `prefers-reduced-motion`.
 *    A real Leaflet instance inside a landing-page modal would pull ~140 KB and
 *    a tile fetch just to show a shape nobody can pan.
 * 2. **Theme-native.** Every colour is a `var(--…)` token or a `color-mix` of
 *    one, so the same markup is a navy blueprint in dark mode and a paper plan
 *    in light. The severity colours are the product's own (`--danger`,
 *    `--chart-2`, `--chart-4`).
 * 3. **Deterministic.** The 95 points were sampled once inside the real
 *    polygons and are baked in, so the picture is identical on every render and
 *    on both sides of the hydration boundary.
 *
 * Three modes share one base:
 *
 *   hero   the whole city with district numbers
 *   slice  the city dimmed behind a hand-drawn lasso; dots outside it fade
 *   flow   the city with a numbered route from overview to decision
 */

type AtlasMode = "hero" | "slice" | "flow";

export interface AtlasMapProps {
  mode?: AtlasMode;
  className?: string;
}

const W = 400;
const H = 260;

/**
 * Each mode frames the city differently, because the panels holding them have
 * different shapes. قم is elongated north–south (aspect ≈ 0.72), so a landscape
 * panel showing the whole thing at 400×260 leaves it occupying 42% of the width
 * and looking like a stamp. The hero therefore gets a portrait crop that fills
 * its plate; the two detail modes keep the full frame.
 */
const FRAME: Record<AtlasMode, string> = {
  hero: "104 2 192 256",
  slice: "0 0 400 260",
  flow: "0 0 400 260",
};

// ─────────────────────────────────────────────────────────────────────────────
// Geometry — projected from `city_zone` (قم), then simplified
// ─────────────────────────────────────────────────────────────────────────────

interface District {
  name: string;
  /** 0..1, drives the plate tint. Centre districts are hotter. */
  heat: number;
  /** Interior point furthest from any boundary, so the number never sits on an edge. */
  lx: number;
  ly: number;
  d: string;
}

const DISTRICTS: ReadonlyArray<District> = [
  {
    name: "۱",
    heat: 0.63,
    lx: 264.8,
    ly: 127.8,
    d: "M250.1 114.2L255.2 107.1L259.3 103.7L263.9 103L267.2 104.1L275.5 99.3L284.5 121.5L283.2 152.1L278.2 153.4L274.8 152.5L246.3 153.3L241 155.2L236.4 162.5L223.6 153L221.3 150.4L245.9 130.2L240.6 125.2L246.6 118.4Z",
  },
  {
    name: "۲",
    heat: 0.75,
    lx: 194.5,
    ly: 143.1,
    d: "M217.7 145.3L216.4 143.4L220.6 140.1L216.3 136.3L200.9 128.5L188.6 126.6L182.5 127.7L180.3 129.2L179.1 131.6L178.7 155.8L175.5 166.1L155.8 168.2L154 175.5L159.3 181.8L163 183.5L168.8 184.2L170.2 183.1L176.3 182.2L180.2 178.6L181.9 173.9L186.9 167.8L191.4 164.1L197.7 161.6L203.1 157.6L206.7 152.3L212.8 149.4L216.3 146.5Z",
  },
  {
    name: "۳",
    heat: 0.48,
    lx: 234.5,
    ly: 103.5,
    d: "M217.2 111.3L195.5 69.1L203.1 62.1L197.6 53.2L196.6 44.2L199.9 37.8L206.3 35L207 33.8L206.7 12L211.2 12.4L211.9 14.8L216.9 54.9L219.9 59.7L231.3 63.6L233.2 66.2L237 85.7L248 89.7L259.4 81.6L271.1 84.6L273.5 90.1L271.2 102.3L267.2 104.1L263.9 103L259.3 103.7L256.5 105.7L240.6 125.2L233.8 123.3L227.8 130.7L225.2 128.6L225.1 124.9L219.2 114.8Z",
  },
  {
    name: "۴",
    heat: 0.74,
    lx: 215.3,
    ly: 175.3,
    d: "M168.8 184.2L177.4 181.4L180.2 178.6L183.5 171.4L186.9 167.8L191.4 164.1L196.5 162.5L202.1 158.4L206.7 152.3L212.8 149.4L217.7 145.3L223.6 153L236.4 162.5L241 170.2L235.9 173.5L237.6 183.1L236.9 186.7L231.7 190.4L230.1 190.6L234 198.7L223.1 200L213.7 197.2L211.4 195.3L207.7 194.2L201.2 194.5L204.1 197L190.9 212.1L182 203.3L168.8 193.3L170.6 192.6L170.2 190.1L171.3 187.4L169.5 184.6Z",
  },
  {
    name: "۵",
    heat: 0.63,
    lx: 255.6,
    ly: 182.5,
    d: "M239 158.9L241 155.2L246.3 153.3L274.8 152.5L279.6 153.3L279.7 160.3L271.9 193.2L269.2 200.3L254.9 200.7L248.5 202.4L240.4 207.6L234 198.7L230.1 190.6L236.2 187.7L237.5 185.6L235.9 173.5L241 170.2L236.4 162.5L238.8 159.2Z",
  },
  {
    name: "۶",
    heat: 0.72,
    lx: 207.3,
    ly: 117.6,
    d: "M215.3 107.8L210.7 98.4L204.6 92.1L198.1 95.6L199.6 108.3L191.8 115.7L186.8 115.5L186.3 117.7L188.6 126.6L199.4 127.8L216.3 136.3L220.6 140.1L222.6 137.7L225.6 126.8L216 109.2Z",
  },
  {
    name: "۷",
    heat: 0.82,
    lx: 235.9,
    ly: 130.8,
    d: "M237.3 137.3L221.3 150.4L216.4 143.4L222.2 138.5L225.2 128.6L228 130.6L233.8 123.3L240.6 125.2L245.9 130.2L238 136.6Z",
  },
  {
    name: "۸",
    heat: 0.3,
    lx: 168,
    ly: 221.8,
    d: "M190.9 212.1L197 218.1L205.9 224.5L196.1 231.3L173 244L162.5 245.8L136.7 244.6L128.2 246.3L124.4 248L115.5 233.3L119.2 228.5L126.9 223.4L134.2 215.5L164.6 199.5L168.8 193.3L182 203.3L190.3 211.5Z",
  },
];

/**
 * The city silhouette, as a union of the eight outer rings. Used to fill the
 * urban area with one flat plate and — more importantly — as a clip path, so a
 * road only brightens where there is actually city under it.
 */
const OUTLINE =
  "M250.1 114.2L255.2 107.1L259.3 103.7L263.9 103L267.2 104.1L275.5 99.3L284.5 121.5L283.2 152.1L278.2 153.4L274.8 152.5L246.3 153.3L241 155.2L236.4 162.5L223.6 153L221.3 150.4L245.9 130.2L240.6 125.2L246.6 118.4Z" +
  "M217.7 145.3L216.4 143.4L220.6 140.1L216.3 136.3L200.9 128.5L188.6 126.6L182.5 127.7L180.3 129.2L179.1 131.6L178.7 155.8L175.5 166.1L155.8 168.2L154 175.5L159.3 181.8L163 183.5L168.8 184.2L170.2 183.1L176.3 182.2L180.2 178.6L181.9 173.9L186.9 167.8L191.4 164.1L197.7 161.6L203.1 157.6L206.7 152.3L212.8 149.4L216.3 146.5Z" +
  "M217.2 111.3L195.5 69.1L203.1 62.1L197.6 53.2L196.6 44.2L199.9 37.8L206.3 35L207 33.8L206.7 12L211.2 12.4L211.9 14.8L216.9 54.9L219.9 59.7L231.3 63.6L233.2 66.2L237 85.7L248 89.7L259.4 81.6L271.1 84.6L273.5 90.1L271.2 102.3L267.2 104.1L263.9 103L259.3 103.7L256.5 105.7L240.6 125.2L233.8 123.3L227.8 130.7L225.2 128.6L225.1 124.9L219.2 114.8Z" +
  "M168.8 184.2L177.4 181.4L180.2 178.6L183.5 171.4L186.9 167.8L191.4 164.1L196.5 162.5L202.1 158.4L206.7 152.3L212.8 149.4L217.7 145.3L223.6 153L236.4 162.5L241 170.2L235.9 173.5L237.6 183.1L236.9 186.7L231.7 190.4L230.1 190.6L234 198.7L223.1 200L213.7 197.2L211.4 195.3L207.7 194.2L201.2 194.5L204.1 197L190.9 212.1L182 203.3L168.8 193.3L170.6 192.6L170.2 190.1L171.3 187.4L169.5 184.6Z" +
  "M239 158.9L241 155.2L246.3 153.3L274.8 152.5L279.6 153.3L279.7 160.3L271.9 193.2L269.2 200.3L254.9 200.7L248.5 202.4L240.4 207.6L234 198.7L230.1 190.6L236.2 187.7L237.5 185.6L235.9 173.5L241 170.2L236.4 162.5L238.8 159.2Z" +
  "M215.3 107.8L210.7 98.4L204.6 92.1L198.1 95.6L199.6 108.3L191.8 115.7L186.8 115.5L186.3 117.7L188.6 126.6L199.4 127.8L216.3 136.3L220.6 140.1L222.6 137.7L225.6 126.8L216 109.2Z" +
  "M237.3 137.3L221.3 150.4L216.4 143.4L222.2 138.5L225.2 128.6L228 130.6L233.8 123.3L240.6 125.2L245.9 130.2L238 136.6Z" +
  "M190.9 212.1L197 218.1L205.9 224.5L196.1 231.3L173 244L162.5 245.8L136.7 244.6L128.2 246.3L124.4 248L115.5 233.3L119.2 228.5L126.9 223.4L134.2 215.5L164.6 199.5L168.8 193.3L182 203.3L190.3 211.5Z";

/**
 * Regional roads. Drawn twice: once at low opacity across the whole frame, then
 * again brighter through a clip of the city, so a highway appears to enter the
 * urban area rather than stop at its edge.
 */
const ROADS = [
  "M-10 118 C60 112 120 104 200 108 C280 112 340 118 410 112",
  "M-10 176 C70 170 140 172 210 178 C280 184 350 180 410 174",
  "M168 -10 C176 50 178 110 174 170 C170 220 176 250 172 272",
  "M232 -10 C226 50 228 110 234 170 C240 220 236 250 240 272",
  "M118 60 C160 72 200 64 250 70 C290 76 320 70 350 62",
  "M120 210 C160 196 200 204 244 196 C286 188 320 194 352 202",
];

/** A faint graticule: enough structure to read as a coordinate space, not a grid. */
const GRATICULE = [
  "M64 -6 Q70 130 64 266",
  "M148 -6 Q152 130 148 266",
  "M252 -6 Q248 130 252 266",
  "M336 -6 Q330 130 336 266",
  "M-6 58 Q200 50 406 58",
  "M-6 132 Q200 126 406 132",
  "M-6 206 Q200 212 406 206",
];

// ─────────────────────────────────────────────────────────────────────────────
// Points — [x, y, severity] where 0 is fatal, 1 injury, 2 damage
// ─────────────────────────────────────────────────────────────────────────────

const DOTS: ReadonlyArray<readonly [number, number, number]> = [
  [283.3, 127.7, 2], [254.3, 119.1, 2], [281.9, 148.9, 2], [284.2, 123.6, 2],
  [227, 145.8, 2], [242.1, 148, 2], [251.7, 151.6, 2], [191, 153.3, 2],
  [188.6, 147.6, 2], [188.6, 165.8, 2], [155.4, 171.7, 2], [158.7, 176, 2],
  [201.1, 136.6, 2], [203.4, 147.8, 2], [222.6, 119.6, 2], [224.5, 73, 2],
  [229.7, 123.5, 2], [211, 33.8, 2], [208.7, 17.9, 2], [197.8, 72.9, 2],
  [218.1, 106, 2], [264, 88.3, 2], [198.1, 193.7, 2], [214.3, 183.5, 2],
  [223.5, 153.2, 2], [229.8, 176.9, 2], [231.3, 159.8, 2], [239.1, 171.2, 2],
  [190, 201.1, 2], [229.5, 194, 2], [211.6, 167.8, 2], [250.2, 159.4, 2],
  [256.1, 190.7, 2], [256.2, 185.2, 2], [246.6, 176.6, 2], [262.7, 182.3, 2],
  [253, 185.8, 2], [243, 166.7, 2], [254.9, 173.3, 2], [249.1, 202, 2],
  [261.8, 183.6, 2], [213.3, 119.2, 2], [193.7, 123.1, 2], [207.1, 118.5, 2],
  [208.1, 113.7, 2], [198.3, 119.5, 2], [201.5, 128, 2], [217.4, 131, 2],
  [188.3, 119.8, 2], [210, 124.8, 2], [238.9, 132.1, 2], [239, 125.5, 2],
  [232.2, 128.7, 2], [226.1, 135.3, 2], [224.5, 131.3, 2], [224.4, 136, 2],
  [223.2, 141.7, 2], [227.2, 133.9, 2], [227.8, 137.4, 2], [230.8, 128.1, 2],
  [228.7, 141.9, 2], [150.2, 210, 2], [176.8, 206.9, 2], [154.1, 241.1, 2],
  [168.7, 210.6, 2], [234.4, 159.7, 1], [264.8, 127.7, 1], [256.1, 145.9, 1],
  [284.3, 122.4, 1], [262.3, 116.9, 1], [193.2, 128, 1], [176, 177.7, 1],
  [179.8, 131.6, 1], [241.4, 92.7, 1], [256, 85, 1], [219.1, 166.7, 1],
  [186.8, 180.3, 1], [228.6, 181.6, 1], [233.2, 184.3, 1], [240, 188.6, 1],
  [196.5, 126, 1], [195.2, 112.9, 1], [231.2, 137.4, 1], [177.5, 231.8, 1],
  [160, 237.4, 1], [187.5, 234.4, 1], [200.6, 136, 0], [186.1, 151.2, 0],
  [195.9, 148.6, 0], [251.3, 171.7, 0], [188.6, 117.1, 0], [205.6, 115.2, 0],
  [227.1, 135.4, 0], [234.9, 134.2, 0], [174.5, 220.9, 0],
];

const SEVERITY = [
  { fill: "var(--danger)", r: 2.6, opacity: 0.95 },
  { fill: "var(--chart-2)", r: 1.7, opacity: 0.85 },
  { fill: "var(--chart-4)", r: 1.05, opacity: 0.45 },
] as const;

/** Two heat halos, at the two densest points of the plate. */
const HALOS = [
  { x: 205, y: 130, r: 40 },
  { x: 186, y: 190, r: 26 },
];

// ─────────────────────────────────────────────────────────────────────────────
// The lasso
// ─────────────────────────────────────────────────────────────────────────────

const SLICE: ReadonlyArray<readonly [number, number]> = [
  [178, 112],
  [224, 100],
  [268, 124],
  [262, 172],
  [226, 196],
  [186, 186],
  [164, 150],
];

function pointInPolygon(
  [px, py]: readonly [number, number],
  polygon: ReadonlyArray<readonly [number, number]>,
) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * The tally under the lasso is derived from the points that are actually drawn
 * inside it, so the card can never claim a number the picture contradicts.
 */
export const SLICE_TALLY = (() => {
  const inside = DOTS.filter(([x, y]) => pointInPolygon([x, y], SLICE));
  return {
    total: inside.length,
    fatal: inside.filter(([, , s]) => s === 0).length,
    injury: inside.filter(([, , s]) => s === 1).length,
    damage: inside.filter(([, , s]) => s === 2).length,
  };
})();

// ─────────────────────────────────────────────────────────────────────────────
// The route
// ─────────────────────────────────────────────────────────────────────────────

const FLOW_POINTS: ReadonlyArray<readonly [number, number]> = [
  [208, 60],
  [196, 124],
  [262, 130],
  [222, 184],
];

const ROUTE = "M208 60 C204 90 198 108 196 124 C210 138 240 138 262 130 C262 152 244 174 222 184";

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export function AtlasMap({ mode = "hero", className }: AtlasMapProps) {
  // Three of these can be mounted at once; duplicate pattern/gradient ids would
  // make the last one win in all three.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const dim = mode === "slice";

  return (
    <svg
      viewBox={FRAME[mode]}
      preserveAspectRatio="xMidYMid meet"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={`atlas-city-${uid}`}>
          <path d={OUTLINE} />
        </clipPath>

        <radialGradient id={`atlas-halo-${uid}`}>
          <stop offset="0%" stopColor="var(--danger)" stopOpacity="0.22" />
          <stop offset="55%" stopColor="var(--danger)" stopOpacity="0.07" />
          <stop offset="100%" stopColor="var(--danger)" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={`atlas-vignette-${uid}`}>
          <stop offset="58%" stopColor="var(--map-canvas)" stopOpacity="0" />
          <stop offset="100%" stopColor="var(--map-canvas)" stopOpacity="0.82" />
        </radialGradient>
      </defs>

      {/* ── Ground ── */}
      <rect width={W} height={H} fill="var(--map-canvas)" />

      <g stroke="color-mix(in oklab, var(--fg) 4%, transparent)" strokeWidth="0.5" fill="none">
        {GRATICULE.map((line) => (
          <path key={line} d={line} />
        ))}
      </g>

      <g opacity={dim ? 0.62 : 1}>
        {/* The urban plate: one flat wash under the districts. */}
        <path d={OUTLINE} fill="var(--fg)" fillOpacity="0.07" />

        {/* Districts. The tint is a whisper of heat, not a choropleth — the
            five analysis cards carry that story; this is the backdrop. */}
        {DISTRICTS.map((district) => (
          <path
            key={district.name}
            d={district.d}
            fill="var(--danger)"
            fillOpacity={0.028 + district.heat * 0.085}
            stroke="color-mix(in oklab, var(--fg) 30%, transparent)"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
        ))}

        {/* Roads outside the city: present, but not competing. */}
        <g
          fill="none"
          stroke="color-mix(in oklab, var(--fg) 12%, transparent)"
          strokeWidth="1.3"
          strokeLinecap="round"
        >
          {ROADS.map((road) => (
            <path key={road} d={road} />
          ))}
        </g>

        {/* Roads inside the city: brighter, because that is where people are. */}
        <g clipPath={`url(#atlas-city-${uid})`}>
          <g
            fill="none"
            stroke="color-mix(in oklab, var(--fg) 22%, transparent)"
            strokeWidth="0.9"
            strokeLinecap="round"
          >
            {ROADS.map((road) => (
              <path key={road} d={road} />
            ))}
          </g>
        </g>

        {HALOS.map((halo) => (
          <circle
            key={`${halo.x}-${halo.y}`}
            cx={halo.x}
            cy={halo.y}
            r={halo.r}
            fill={`url(#atlas-halo-${uid})`}
          />
        ))}
      </g>

      {/* ── Points ── */}
      {DOTS.map(([x, y, s], index) => {
        const style = SEVERITY[s];
        const lit = mode !== "slice" || pointInPolygon([x, y], SLICE);
        return (
          <g key={index} opacity={lit ? 1 : 0.16}>
            {s === 0 && (
              <circle
                cx={x}
                cy={y}
                r={style.r + 2.2}
                fill="none"
                stroke="var(--danger)"
                strokeOpacity="0.35"
                strokeWidth="0.7"
              />
            )}
            <circle
              cx={x}
              cy={y}
              r={style.r}
              fill={style.fill}
              opacity={style.opacity}
              stroke="var(--map-canvas)"
              strokeWidth="0.35"
            />
          </g>
        );
      })}

      {/* ── Mode overlays ── */}

      {mode === "hero" && (
        <>
          {/* One live point: a slow halo, so the plate is not a screenshot. */}
          <circle
            cx={205}
            cy={130}
            r={4.5}
            fill="none"
            stroke="var(--danger)"
            strokeWidth="1"
            strokeOpacity="0.7"
            className="atlas-pulse"
          />
          {DISTRICTS.map((district) => (
            <text
              key={district.name}
              x={district.lx}
              y={district.ly + 2.4}
              textAnchor="middle"
              fontSize="7"
              fontWeight={500}
              fill="var(--fg-muted)"
              stroke="var(--map-canvas)"
              strokeWidth="2.2"
              strokeOpacity="0.9"
              paintOrder="stroke"
            >
              {district.name}
            </text>
          ))}
        </>
      )}

      {mode === "slice" && (
        <>
          <path
            d={`M${SLICE.map(([x, y]) => `${x} ${y}`).join(" L")} Z`}
            fill="var(--brand)"
            fillOpacity="0.1"
            stroke="var(--brand)"
            strokeWidth="1.4"
            strokeDasharray="4 3"
            strokeLinejoin="round"
          />
          {SLICE.map(([x, y]) => (
            <rect
              key={`${x}-${y}`}
              x={x - 2.2}
              y={y - 2.2}
              width="4.4"
              height="4.4"
              rx="1"
              fill="var(--surface)"
              stroke="var(--brand)"
              strokeWidth="1"
            />
          ))}
          {/* A cursor resting on the last vertex, so the shape reads as drawn. */}
          <path
            d="M264 174 L264 184 L267 181.4 L269.4 185.6 L271.4 184.6 L269 180.6 L273 180 Z"
            fill="var(--brand)"
            stroke="var(--map-canvas)"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
        </>
      )}

      {mode === "flow" && (
        <>
          <path
            d={ROUTE}
            fill="none"
            stroke="var(--brand)"
            strokeWidth="1.7"
            strokeDasharray="5 4"
            strokeLinecap="round"
            strokeOpacity="0.9"
            className="atlas-dash"
          />
          {FLOW_POINTS.map(([x, y], index) => (
            <g key={index}>
              <circle cx={x} cy={y} r={9.5} fill="var(--brand)" fillOpacity="0.16" />
              <circle
                cx={x}
                cy={y}
                r={7}
                fill="var(--brand)"
                stroke="var(--map-canvas)"
                strokeWidth="1.6"
              />
              <text
                x={x}
                y={y + 2.4}
                textAnchor="middle"
                fontSize="6.2"
                fontWeight={700}
                fill="#ffffff"
              >
                {["۱", "۲", "۳", "۴"][index]}
              </text>
            </g>
          ))}
        </>
      )}

      {/* Vignette last: it pulls the eye to the centre without touching the data. */}
      <rect width={W} height={H} fill={`url(#atlas-vignette-${uid})`} pointerEvents="none" />
    </svg>
  );
}

export default AtlasMap;
