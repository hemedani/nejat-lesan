# Patrol Review Map (Phase 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the map surface to the patrol review center (FR-005/006/007): report points with spatial selection, map services and settings, the spec filter set, and per-case location correction with a separate location save/cancel scope.

**Architecture:** Extend the existing shared oversight filter struct/pipeline so list, total, status counts and stats all honour the new filters and `$geoWithin` geometry. A single list response carries both rows and optional map points/scope total. The frontend keeps all spatial rules in pure modules (`review-map-geo.ts`, `review-map-layers.ts`) tested without Leaflet; `react-leaflet` only renders tiles, markers/clusters and shape overlays. Location correction reuses the existing `reviewUpdate` acts and optimistic `expectedUpdatedAt` guard.

**Tech Stack:** Deno + Lesan + MongoDB aggregation (`$unionWith`, `$geoWithin`, `$expr`), Next.js 15 client components, TypeScript, `react-leaflet` 5 / `leaflet` 1.9.4, existing `react-multi-date-picker`, existing `Button`/`MyInput`/`FilterPill` primitives.

**Spec:** `docs/superpowers/specs/2026-12-23-patrol-review-map-design.md` (implements FR-005, FR-006, FR-007, BR-006, BR-008, VR-003, VR-004 from `qa_docs/patrol_dashboard/Nejat_Freeway_Patrol_Center/Nejat_Freeway_Patrol_Center_SPEC.md`).

## Global Constraints

- Do **not** change any file under `back/models/`. No new collections, no new npm or Deno dependencies.
- Every user-facing string is Persian/RTL. Backend validation errors throw Persian `Error` messages; frontend errors go through `getPatrolErrorMessage` and `unwrapApiResponse`.
- Do not repurpose `serial`, `seri`, `form_definition_id`, `form_answers`, `dynamic_answers` or `incident_severity`.
- Backend formatting follows `back/deno.json`: tabs, 80 columns, 4-space indent. Frontend uses 2 spaces.
- Never hand-build panel URLs in components; use `patrolManagerRoutes` / `reportDetailHref`.
- Do not commit unless the user explicitly asks. This plan has no commit steps.
- Regenerate `back/declarations/selectInp.ts` and copy it to `front/src/types/declarations/selectInp.ts` after act schema changes.
- DB-sharing Deno tests run one file at a time.
- `front/src/app/globals.css` forces `.leaflet-container { height: 100% !important }`: every `MapContainer` is `h-full w-full` inside a sized wrapper div.
- Geometry is temporary (component state, never in the URL); map service keys are in-memory only (never localStorage/cookies).

## Review Focus

1. **Blank map (collapsed height):** a fixed height class on `MapContainer` is silently inert under the global `.leaflet-container` rule, so the map renders a few pixels tall while tiles load. Every new map puts the height on its wrapper and `h-full` on `MapContainer`.
2. **Persian/Arabic text variants:** report numbers, accident types and road direction are stored in free Persian text with Persian/Arabic digits, `ي`/`ك`, ZWNJ, extra spaces and «در صحنه» suffixes; a literal filter that matches only one spelling silently drops valid rows. Normalise both sides.
3. **Filter disagreement between table and map:** geometry, status, date or type filters honoured by rows but not by `map.points`, `scopeTotal`, `statusCounts` or stats make the counters contradict the table. Every new filter lives in the one shared match/pipeline helper.
4. **Unlocated and sync-rejected rows:** `$geoWithin` excludes documents without a valid location; map points exclude `sync_status: "rejected"`; the table keeps rejected rows. A shape active must not claim unlocated rows are "in the area".
5. **Location save scope:** changing the pin must not submit unrelated unsaved edits, must round to six decimals, must refuse an empty patch, and must respect the `under_review` lock and the concurrent-edit conflict. Cancel restores only location/direction/lane, not other drafts.

---

### Task 1: Oversight filter values, normalisers and geometry validation (pure)

**Files:**
- Create: `back/src/incident_report/oversight/filterValues.ts`
- Modify: `back/src/incident_report/oversight/filterStruct.ts`
- Modify: `back/src/incident_report/oversight/pipeline.ts` (type `OversightRowFilters` fields only)
- Modify: `back/src/incident_report/oversight/getOversightList/getOversightList.val.ts`
- Test: `back/test/oversight-list-test.ts` (pure section at the top)

**Interfaces:**
- Consumes: `@deps` (`array`, `boolean`, `enums`, `objectIdValidation`, `optional`, `string`), `@model` (`geoJSONStruct`), `models/incident_report.ts` enums.
- Produces in `filterValues.ts`:
  - `type OversightGeometry = { type: "Polygon"; coordinates: number[][][] }`
  - `normalizeReportNumber(value: string): string`
  - `normalizeNumberTokens(raw: string): string[]`
  - `normalizeAccidentType(value: string): string`
  - `assertValidGeometryFilter(geometry: unknown): asserts geometry is OversightGeometry`
  - `prepareOversightFilters(set: Record<string, unknown>): OversightRowFilters` (imports `OversightRowFilters` type from `./pipeline.ts`)
- Produces in `filterStruct.ts` (added keys): `number`, `accidentTypes`, `collisionTypes`, `travelDirection`, `sendFrom`, `sendTo`, `geometry`.
- Produces in `getOversightList.val.ts` (added keys): `includeMap`, `scopeReviewStatus`, `scopeGroupKeys`.

- [ ] **Step 1: Write failing pure assertions in `back/test/oversight-list-test.ts`**

Add imports from `../src/incident_report/oversight/filterValues.ts` and assertions matching these cases:

```ts
// normalisation
assertEquals(normalizeReportNumber("۱۲٣ ي ك\u200cABC"), "123 ی ک abc");
assertEquals(normalizeNumberTokens("  REP-۱۲  ي "), ["rep-12", "ی"]);
assertEquals(normalizeAccidentType(" فوتی در صحنه "), "فوتی");
assertEquals(normalizeAccidentType("فوتی"), "فوتی");

// geometry validation
const square = { type: "Polygon", coordinates: [[[51, 35], [52, 35], [52, 36], [51, 36], [51, 35]]] };
assertValidGeometryFilter(square);
for (const bad of [
  { type: "Polygon", coordinates: [[[51, 35], [52, 35], [52, 36]]] },          // < 4 positions
  { type: "Polygon", coordinates: [[[51, 35], [52, 35], [52, 36], [51, 36]]] }, // unclosed
  { type: "Polygon", coordinates: [[[181, 35], [52, 35], [52, 36], [181, 35]]] }, // lng out of range
  { type: "Polygon", coordinates: [[[51, 91], [52, 35], [52, 36], [51, 91]]] },   // lat out of range
]) {
  let message = "";
  try {
    assertValidGeometryFilter(bad);
  } catch (error) {
    message = (error as Error).message;
  }
  assertEquals(message, "محدوده انتخابی معتبر نیست.");
}

// prepareOversightFilters extracts/normalises and ignores list-only keys
const prepared = prepareOversightFilters({
  number: "۱۲-ي", accidentTypes: ["فوتی در صحنه"], collisionTypes: [" رگباری "],
  travelDirection: "WEST", sendFrom: "2026-10-01", sendTo: "2026-10-02",
  geometry: square, includeMap: true, scopeReviewStatus: ["approved"],
});
assertEquals(prepared.numberTokens, ["12-ی"]);
assertEquals(prepared.accidentTypes, ["فوتی"]);
assertEquals(prepared.collisionTypes, ["رگباری"]);
assertEquals(prepared.travelDirection, "WEST");
assertEquals(prepared.geometry, square);
assert(!("includeMap" in prepared), "list-only keys never enter row filters");
```

- [ ] **Step 2: Run it and verify failure**

Run: `cd back && deno test -A test/oversight-list-test.ts`
Expected: FAIL importing `filterValues.ts`.

- [ ] **Step 3: Implement `filterValues.ts` and extend the structs**

`normalizeReportNumber`: map U+06F0–06F9 and U+0660–0669 to ASCII digits, `ي`→`ی`, `ك`→`ک`, U+200C→space, lowercase ASCII, `trim()`.
`normalizeNumberTokens`: `normalizeReportNumber(raw).split(/\s+/).filter(Boolean)`.
`normalizeAccidentType`: `trim()` then remove trailing `" در صحنه"`; `value.replace(" در صحنه", "").trim()`.
`assertValidGeometryFilter`: require `type === "Polygon"`, `coordinates` a non-empty array of rings; each ring is an array with length ≥ 4, first and last coordinate equal on both numbers, every coordinate is an array of 2 finite numbers with lng in `[-180,180]` and lat in `[-90,90]`; otherwise `throw new Error("محدوده انتخابی معتبر نیست.")`.
`prepareOversightFilters`: copy `dateFrom`, `dateTo`, `groupKeys`, `syncStatus`, `reviewStatus`, `officerIds`, `appVersions`, `unlinkedOnly`, `search` when the right primitive/array type; set `numberTokens` from a string `set.number`; map `accidentTypes`/`collisionTypes` string arrays through trim/normalise and drop empties; set `travelDirection` only for `"WEST"|"EAST"`; copy string `sendFrom`/`sendTo`; validate and set `geometry` when `set.geometry` is an object; never include `includeMap`, `scopeReviewStatus`, `scopeGroupKeys`, `page`, `limit`, `sort`.

`oversightFilterStruct()` additions (exact):
```ts
number: optional(string()),
accidentTypes: optional(array(string())),
collisionTypes: optional(array(string())),
travelDirection: optional(enums(["WEST", "EAST"])),
sendFrom: optional(string()),
sendTo: optional(string()),
geometry: optional(geoJSONStruct("Polygon")),
```
`getOversightList.val.ts` additions (exact):
```ts
includeMap: optional(boolean()),
scopeReviewStatus: optional(array(incident_report_review_status_emums)),
scopeGroupKeys: optional(array(string())),
```
(`boolean` and the enum import come from `@deps`/the model, matching existing imports.)

- [ ] **Step 4: Run pure assertions**

Run: `cd back && deno test -A test/oversight-list-test.ts`
Expected: PASS (existing pipeline tests plus the new filter-values assertions; `deno check src/incident_report/oversight/filterValues.ts` also passes).

### Task 2: Pipeline filters, map-point pipelines and acts

**Files:**
- Modify: `back/src/incident_report/oversight/pipeline.ts`
- Modify: `back/src/incident_report/oversight/getOversightList/getOversightList.fn.ts`
- Modify: `back/src/incident_report/oversight/getOversightStats/getOversightStats.fn.ts`
- Test: `back/test/oversight-list-test.ts` (pipeline + DB sections)

**Interfaces:**
- Consumes: `prepareOversightFilters`, `OversightGeometry`, `normalizeAccidentType` from `filterValues.ts` (Task 1).
- Produces in `pipeline.ts`:
  - `OversightRowFilters` adds `numberTokens?: string[]`, `accidentTypes?: string[]`, `collisionTypes?: string[]`, `travelDirection?: "WEST" | "EAST"`, `sendFrom?: string`, `sendTo?: string`, `geometry?: OversightGeometry`.
  - `ROW_PROJECTION` adds `"collision_type._id": 1`, `"collision_type.name": 1`, `travel_direction: 1`.
  - `directionPattern(direction: "WEST" | "EAST"): string`
  - `MAP_POINT_PROJECTION: Document`
  - `mapPointsPipeline(scope: Document, filters: OversightRowFilters): Document[]`
  - `scopeCountPipeline(scope: Document, filters: OversightRowFilters): Document[]`
- Result of `getOversightList` when `includeMap === true`:
  `{ rows, total, statusCounts, map: { scopeTotal: number, points: Record<string, unknown>[] } }`; without `includeMap`, the `map` key is absent.

- [ ] **Step 1: Add failing pipeline assertions**

Cases to add to the pure section:
- Direction: `directionPattern("WEST")` matches «اهواز - بندر امام» and «اهواز به بندر امام» but not «بندر امام به اهواز»; `directionPattern("EAST")` matches the reverse; the shared match for `travelDirection: "WEST"` contains an `$or` with `travel_direction` `$regex` and `dynamic_answers.$elemMatch.question_key` regex `(^|\.)direction$`.
- Accident-only: `accidentTypes: ["فوتی"]` closes the report branch with `form_definition_id: { $in: [] }` and gives the accident branch a `$expr` containing `$replaceAll` with `" در صحنه"`; `collisionTypes` similarly closes the report branch and trims `collision_type.name`.
- Number: `numberTokens: ["12", "ی"]` adds one `$addFields` stage before the combined `$match` computing `report_number_norm` with `$translate` (both Persian and Arabic digit strings) and `$trim`, and the shared match has `$expr` with two `$regexMatch` clauses over `$report_number_norm`, escaped via the existing `escapeRegex`.
- Dates: `sendFrom`/`sendTo` produce a `reported_at` range with the same `moment(...).startOf("day")` / `.endOf("day")` boundaries as `sort_at`; both ranges coexist when occurrence dates are also present.
- Geometry: `geometry` sets `sharedMatch.location = { $geoWithin: { $geometry } }`; `mapPointsPipeline` appends `sync_status: { $ne: "rejected" }` and `"location.coordinates.0": { $exists: true }`, sorts `{ sort_at: -1, _id: -1 }` and projects `MAP_POINT_PROJECTION` with `has_facility_damage` `$cond` on `$eq: ["$source","accident"]` and `$size` of `$facility_damage_dtos`.
- Delimiter: existing search escaping and combined-`$and` tests keep passing.

- [ ] **Step 2: Run pure assertions and verify failure**

Run: `cd back && deno test -A test/oversight-list-test.ts`
Expected: FAIL (new exports / missing stages).

- [ ] **Step 3: Implement the pipeline changes**

- `branchMatches`: after `groupKeys` handling, if `accidentTypes?.length || collisionTypes?.length`:
  - force `reportMatch.form_definition_id = { $in: [] as ObjectId[] }`;
  - build `$expr` clauses for accident branch:
    - accident types: `{ $in: [ { $trim: { input: { $replaceAll: { input: { $ifNull: ["$type.name", ""] }, find: " در صحنه", replacement: "" } } } }, accidentTypes ] }` (values already normalised by `prepareOversightFilters` for act paths; direct callers pass normalised values);
    - collision types: `{ $in: [ { $trim: { input: { $ifNull: ["$collision_type.name", ""] } } }, collisionTypes ] }`;
  - combine clauses under one `$expr` (`$and` when two) and add to `accidentMatch` (keeping `_id` sentinel when groupKeys excluded accidents; use `$and` of `_id` and `$expr` only then).
- `directionPattern`: canonical pairs `WEST = اهواز به بندر امام`, `EAST = بندر امام به اهواز`; build `tolerant(word)` replacing `ی` with `[یي]`, `ک` with `[کك]`, whitespace with `\s*`; pattern `${tolerant(from)}\s*(?:به|تا|-|–|—)\s*${tolerant("بندر امام")}`; `dynamic_answers` clause: `{ $elemMatch: { question_key: { $regex: "(^|\\.)direction$" }, $or: [{ value: pattern }, { answer_name: pattern }] } }`; add the two-clause `$or` group through `orGroups`.
- `sharedMatch`:
  - `localDayRange(from?, to?)` helper returning `{ $gte?, $lte? }` via `moment`; `sortAtRange` keeps `{ sort_at: range }`; send range sets `reported_at: localDayRange(sendFrom, sendTo)`.
  - geometry sets `location: { $geoWithin: { $geometry: filters.geometry } }`.
  - number tokens: when `numberTokens?.length`, add a stage in `oversightMatchStages` between `unionPrelude` and the combined match:
    `{ $addFields: { report_number_norm: { $trim: { input: { $toLower: { $replaceAll: { input: { $replaceAll: { input: { $replaceAll: { input: { $translate: { input: { $toString: { $ifNull: ["$report_id", { $ifNull: ["$serial", ""] }] } }, alphabet: "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", newAlphabet: "01234567890123456789" } }, find: "ي", replacement: "ی" } }, find: "ك", replacement: "ک" } }, find: "\u200c", replacement: " " } } } } } } }`
    and add `$expr` to the shared match: one token → one `$regexMatch`, several → `$and` of `$regexMatch` (`input: "$report_number_norm"`, `regex: escapeRegex(token)`, `options: "i"`). `escapeRegex` stays the same metacharacter escaper.
- `ROW_PROJECTION` adds the three fields listed above.
- `MAP_POINT_PROJECTION` and `mapPointsPipeline` / `scopeCountPipeline` exactly as the spec §List result and map points describe; `scopeCountPipeline` takes row filters whose `reviewStatus`/`groupKeys` are the scope values.
- `getOversightList.fn.ts`: `const rowFilters = prepareOversightFilters(set); const filters: OversightFilters = { ...rowFilters, page, limit, sort };` build `resultRows` and `countRows` as now; when `set.includeMap === true`:
  - `scopeFilters = { reviewStatus: scopeReviewStatus, groupKeys: scopeGroupKeys }` from `set` (only when `scopeReviewStatus` is a non-empty array), compute scope total with `scopeCountPipeline(scope, scopeFilters)`; if `scopeReviewStatus` absent use `facet.total?.[0]?.n ?? 0`;
  - points = `collection.aggregate(mapPointsPipeline(scope, rowFilters)).toArray()`;
  - run the four aggregations in one `Promise.all`;
  - return `{ rows, total, statusCounts, map: { scopeTotal, points } }`; omit `map` otherwise.
- `getOversightStats.fn.ts`: `const filters = prepareOversightFilters(set);` (replaces the hand-built object).
- Ensure `overflow` / `rejected` rows are only excluded from map points, never from rows/total/statusCounts.

- [ ] **Step 4: Add real-DB act tests in `back/test/oversight-list-test.ts`**

Extend the helpers:
- `listReports` return type adds `map?: { scopeTotal: number; points: Array<Record<string, unknown>> }`.
- add `statsReport(set, userId)` calling `getOversightStats` through `getAtcsWithServices().main["incident_report"]["getOversightStats"]` (same context/token pattern as `listReports`, handling `validationRunType`).
- extend `seedLinkedAccident(label, targetOrg, targetRoad, syncStatus = "synced", appVersion = "1.4.2", extra: Record<string, unknown> = {})` spreading `extra` last into `doc`; extend `seedReport(label, targetOrg, targetRoad, extra: Record<string, unknown> = {})` likewise.

Add DB tests (each with a fresh org/road/head from `insertOrg` + `insertUser` for isolation):
1. **Geometry parity**: inside/outside accident + inside/outside report + one accident with no location; polygon covering only the inside points. Assert `rows` and `total` contain only the two inside rows, `statusCounts` counts only them, `map.points` ids equal inside rows, and `statsReport({ geometry })` `byOfficer` sums to 2. Assert invalid polygon (3-point ring) rejects with `محدوده انتخابی معتبر نیست.`.
2. **Direction**: accidents with `travel_direction: "اهواز - بندر امام"`, `"بندر امام به اهواز"`, a QA-snapshot accident (`travel_direction` absent, `dynamic_answers: [{ question_key: "direction", value: "اهواز به بندر امام" }]`), another with `dynamic_answers` key `"vehicles[0].direction"` reverse, and one `"محور شرق"`. `travelDirection: "WEST"` returns the first and QA one; `"EAST"` returns the reverse pair, never crossing.
3. **Severity and collision**: accident `type: { _id, name: "فوتی در صحنه" }` + `collision_type: { _id, name: " رگباری " }`, a second accident `type.name: "خسارتی"`, a report. `accidentTypes: ["فوتی"]` returns only the fatal accident (report excluded); `collisionTypes: ["رگباری"]` returns only the collision accident; neither matches the other.
4. **Number tokens**: accident `report_id: "REP-۱۴۰۵ ي ك\u200cالف"` and report `report_id: "INC-1405-ي"`; `number: "۱۴۰۵ ي"` and `number: "1405"` return the expected subsets; Arabic digits `"١٤٠٥"` match the same as Persian; whitespace-only number adds no filter.
5. **Send vs occurrence dates**: accident with `date_of_accident` on 2026-09-01 and `reported_at` on 2026-10-05 local; `dateFrom/dateTo = 2026-09-01` finds it; `sendFrom/sendTo = 2026-10-05` finds it; `sendFrom/sendTo = 2026-10-06` does not while occurrence still does; both ranges together require both.
6. **`includeMap`**: dedicated org with approved located accident, submitted located accident, sync-rejected located accident, approved accident without location, approved located report. Call list with `includeMap: true`, `reviewStatus: ["approved"]`, `groupKeys: ["accident"]`, `scopeReviewStatus: ["approved"]`, `scopeGroupKeys: ["accident"]`: `map.points` contains only the approved located accident (no rejected, no unlocated, no report); `map.scopeTotal` is 1 regardless of user type/status filters; omitting `includeMap` returns no `map` property.
7. **Stats honour new filters**: `statsReport({ accidentTypes: ["فوتی"], travelDirection: "WEST" })` counts only matching rows in `byOfficer` totals (use the direction/number fixtures or fresh ones).

- [ ] **Step 5: Run backend tests one file at a time and typecheck**

Run: `cd back && deno test -A test/oversight-list-test.ts`
Run: `cd back && deno test -A test/oversight-review-bulk-test.ts`
Run: `cd back && deno check mod.ts`
Expected: all pass; no model diff.

### Task 3: Declarations and frontend service/action types

**Files:**
- Modify: `back/declarations/selectInp.ts` (regenerated), `front/src/types/declarations/selectInp.ts` (copied)
- Modify: `front/src/services/report-sources.ts`
- Modify: `front/src/app/actions/incident_report/getOversightList.ts`
- Modify: `front/src/app/actions/incident_report/getOversightStats.ts`

**Interfaces:**
- `OversightGeometry = { type: "Polygon"; coordinates: number[][][] }`
- `OversightFilters` adds `number`, `accidentTypes`, `collisionTypes`, `travelDirection?: "WEST" | "EAST"`, `sendFrom`, `sendTo`, `geometry`.
- `OversightListFilters = OversightFilters & { includeMap?: boolean; scopeReviewStatus?: ReviewStatus[]; scopeGroupKeys?: string[] }`
- `OversightMapPoint`: `{ _id, source, report_id?, serial?, group_key?, group_title?, group_icon?, location?, review_status?, sync_status?, type?: { _id?, name? }, has_facility_damage?: boolean }`
- `OversightMapResult = { scopeTotal: number; points: OversightMapPoint[] }`
- `OversightListResult` adds `map?: OversightMapResult`
- `OversightRow` adds `collision_type?: { _id?: string; name?: string }` and `travel_direction?: string`.

- [ ] **Step 1: Regenerate and copy declarations**

Run: `cd back && TYPE_GENERATION=true SERVER_PORT=14098 deno run -A ./mod.ts` (stop it once generation completes), then `cp back/declarations/selectInp.ts front/src/types/declarations/selectInp.ts`.
Expected: the generated `getOversightList` / `getOversightStats` set types include the new keys; no act names added/removed.

- [ ] **Step 2: Extend types and forward new keys**

- In `report-sources.ts` add the types above and the new row/filter fields.
- In `getOversightList.ts`: take `filters: OversightListFilters = {}`; build `set: Act["set"]` with `number`, `accidentTypes`, `collisionTypes`, `travelDirection`, `sendFrom`, `sendTo`, `geometry`, `includeMap`, `scopeReviewStatus`, `scopeGroupKeys`; unwrap response body including `map?: Partial<OversightMapResult>`; return `map: body?.map ? { scopeTotal: body.map.scopeTotal ?? 0, points: body.map.points ?? [] } : undefined`, omitting the key when absent.
- In `getOversightStats.ts`: `StatsFilters = Omit<OversightFilters, "page" | "limit"> & { thresholdHours?: number }`; add the new row filter keys to `set` (list-only scope keys are already excluded by the `Omit`/type absence).

- [ ] **Step 3: Typecheck**

Run: `cd front && ./node_modules/.bin/tsc --noEmit -p tsconfig.json`
Expected: passes (or only pre-existing unrelated errors from mid-task components; none from these files).

### Task 4: Pure map geometry module

**Files:**
- Create: `front/src/utils/review-map-geo.ts`
- Create: `.workbuddy-ai/tools/review-map-geo-test.py`
- Create: `.workbuddy-ai/tools/review-map-geo.test.mjs`

**Interfaces:**
- Constants: `TILE_SIZE = 256`, `MIN_ZOOM = 5`, `MAX_ZOOM = 19`, `CLUSTER_DISTANCE = 31`, `CLUSTER_ZOOM_STEP = 1.5`, `MAX_MERCATOR_LAT = 85.05112878`, `CIRCLE_SEGMENTS = 32`, `FALLBACK_CENTER = { lat: 32.4279, lng: 53.688 }`.
- Types: `WorldPoint = { x: number; y: number }`, `LatLng = { lat: number; lng: number }`, `MapShape = rectangle|circle|polygon` (rectangle `{ type, minX, minY, maxX, maxY }`, circle `{ type, x, y, radius }`, polygon `{ type, points: WorldPoint[] }`), `MapDraft = { type: "polygon"; points: WorldPoint[] } | { type: "rectangle"; start: WorldPoint; current: WorldPoint } | { type: "circle"; center: WorldPoint; current: WorldPoint } | null`.
- Functions: `project(lat, lng): WorldPoint`, `unproject(point): LatLng`, `wrapDelta(dx): number`, `roundCoordinate(value): number`, `validCoordinates(location: { type?: string; coordinates?: unknown } | undefined): boolean`, `pointLatLng(location): LatLng | null`, `draftToShape(draft: MapDraft): MapShape | null`, `shapeContains(shape, point: WorldPoint): boolean`, `shapeToGeoJsonPolygon(shape): OversightGeometry | null`, `groupMarkers<T extends { id: string; lat: number; lng: number }>(points: T[], zoom: number): MarkerGroup<T>[]`, `canZoomSeparate<T>(group: MarkerGroup<T>, zoom: number): boolean`, `pinTone(point): "unapproved" | "damage" | "crash" | "defect"`, `pinColor(tone): string`, `boundsForPoints(points: LatLng[]): { center: LatLng; zoom: number }`.
- `type MarkerGroup<T> = { key: string; markers: T[]; x: number; y: number; lat: number; lng: number }` (`x`/`y` pixel centroid in the unwrapped frame relative to the first marker; `lat`/`lng` centroid).

- [ ] **Step 1: Write the tool and failing assertions**

Create `review-map-geo-test.py` mirroring `review-center-test.py`: it compiles only `src/utils/review-map-geo.ts` (Task 5 adds `src/utils/review-map-layers.ts` to its module list), flattens emits, copies `review-map-geo.test.mjs`, runs node. In `review-map-geo.test.mjs` assert:
- `project(0, 0)` = `{ x: 0.5, y: 0.5 }`; `project(90, 0).y` equals `project(MAX_MERCATOR_LAT, 0).y`; `project(0, 180).x === 1`; `unproject(project(lat, lng))` round-trips within `1e-9`; `wrapDelta(0.6) ≈ -0.4`, `wrapDelta(-0.6) ≈ 0.4`, `wrapDelta(0) === 0`.
- `roundCoordinate(35.12345678) === 35.123457`; `validCoordinates({ type: "Point", coordinates: [51, 35] })` true and out-of-range/non-finite/missing false.
- rectangle inclusive bounds (point on edge true, outside false); circle Euclidean (radius 0.1 around center, edge true, just outside false); polygon ray cast: point inside true, outside false, on vertical edge does not throw, plus/minus points straddling a vertex give consistent parity.
- `draftToShape` and `shapeToGeoJsonPolygon`: rectangle returns a closed 5-position ring; polygon with fewer than 3 points returns `null`; circle returns `CIRCLE_SEGMENTS + 1` positions with first equal last; all lng/lat finite and in range.
- `groupMarkers`: two points within 31 px at zoom 10 group together; three points where first and third are > 31 px but adjacent are < 31 px split into groups (all-member condition); centroid is mean; `canZoomSeparate` true for a tight pair only when next zoom (> current, min of `MAX_ZOOM`) separates every pair, false at `MAX_ZOOM` and false for a group that stays within 31 px at zoom + 1.5.
- `pinTone`: submitted → `unapproved`; approved/completed accident with damage → `damage`; approved accident without → `crash`; approved report → `defect`; `pinColor` returns `#687b8c`, `#c53f56`, `#c46b2d`, `#ab790c` respectively.
- `boundsForPoints([])` = `{ center: FALLBACK_CENTER, zoom: MIN_ZOOM }`; two points get a center inside their bounds and zoom within `[MIN_ZOOM, MAX_ZOOM]`; a single point returns zoom 14.

- [ ] **Step 2: Verify failure**

Run: `python3 .workbuddy-ai/tools/review-map-geo-test.py`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `review-map-geo.ts`**

Web Mercator projection with `MAX_MERCATOR_LAT` clamp and longitude wrap; rectangle/circle/polygon predicates exactly as spec; polygon ray cast with `|| Number.EPSILON`; ring builders closed; `groupMarkers` per the spec's scale/`wrapDelta`/all-member greedy rule; `canZoomSeparate` per the +1.5 rule; pin tones/colours per spec; `boundsForPoints` per the assertions above (single point zoom 14; otherwise span formula clamped to `[MIN_ZOOM, MAX_ZOOM]`).

- [ ] **Step 4: Verify pass**

Run: `python3 .workbuddy-ai/tools/review-map-geo-test.py`
Expected: PASS for geo cases.

### Task 5: Pure map layer service module

**Files:**
- Create: `front/src/utils/review-map-layers.ts`
- Modify: `.workbuddy-ai/tools/review-map-geo.test.mjs`

**Interfaces:**
- `type MapLayerId = "osm" | "mapir" | "google"`, `type MapKeys = { mapir?: string; google?: string }`.
- `REVIEW_MAP_LAYERS`: entries with `id`, `label` («OpenStreetMap (OSM)», «map.ir», «Google Earth · ماهواره‌ای»), `attribution` (OSM copyright string, map.ir string).
- `GOOGLE_SATELLITE_DEPLOYMENT = { authorized: false }`.
- `layerAvailability(layer: MapLayerId, keys: MapKeys): { available: boolean; reason?: string }`.
- `tileUrl(layer: MapLayerId, keys: MapKeys): string | null`.
- `setMapKeys(next: Partial<MapKeys>): void`, `getMapKeys(): MapKeys`.
- Layer status copy constants (or strings used by components): loading «در حال دریافت نقشه …», ready «OSM فعال است», partial «OSM فعال است · بخشی از کاشی‌ها هنوز دریافت نشده‌اند», error «دریافت کاشی‌های … موفق نبود.»; map.ir ready/partial same wording replacing OSM with map.ir; settings copy per spec.

- [ ] **Step 1: Add failing assertions to `review-map-geo.test.mjs`**

- `layerAvailability("osm", {})` available; `("mapir", {})` unavailable with reason «لایه map.ir به کلید دسترسی نیاز دارد.»; `("mapir", { mapir: " key " })` available; `("google", { google: "key" })` unavailable with «نمای ماهواره‌ای گوگل · نیازمند مجوز استقرار و کلید API».
- `tileUrl("osm", {})` is the OSM XYZ URL; `tileUrl("mapir", { mapir: "abc" })` equals `https://map.ir/shiveh/xyz/1.0.0/Shiveh:Shiveh@EPSG:3857@png/{z}/{x}/{y}.png?x-api-key=abc`; `tileUrl("google", { google: "x" })` is `null`.
- `setMapKeys({ mapir: "  k1  " })` trims; `getMapKeys().mapir === "k1"`; setting `{ mapir: undefined }` clears it; a fresh module import starts empty (session memory only).

- [ ] **Step 2: Implement and verify**

Implement the module with a module-level `let mapKeys: MapKeys = {}`; `tileUrl` returns the exact strings; then run `python3 .workbuddy-ai/tools/review-map-geo-test.py` and expect PASS.

### Task 6: Review queue model — map mode, filters, Jalali dates

**Files:**
- Modify: `front/src/utils/review-queue.ts`
- Modify: `.workbuddy-ai/tools/review-center.test.mjs`

**Interfaces:**
- `type ReviewCenterMode = "queue" | "archive" | "map"`.
- `type ReviewDirection = "WEST" | "EAST"`; `type ReviewDatePreset = "7" | "30" | "365"`.
- `ReviewCenterFilters` fields: existing plus `number?`, `accidentTypes?: string[]`, `collisionTypes?: string[]`, `officerIds?: string[]`, `travelDirection?: ReviewDirection`, `sendFrom?`, `sendTo?`, `eventPreset?: ReviewDatePreset`, `sendPreset?: ReviewDatePreset`.
- Query keys: `number`, `severity` (comma list → `accidentTypes`), `collision` (→ `collisionTypes`), `officer` (→ `officerIds`), `direction`, `sendFrom`, `sendTo`, `eventPreset`, `sendPreset`; existing keys unchanged.
- `parseReviewCenterSearch(raw, mode)` / `toReviewCenterQuery(filters, mode?)`: mode `"map"` ignores `status` and `type` query values and serialization omits them. Scope modes unchanged otherwise.
- Exports: `parseJalaliInput(text?: string): CivilDate | null`, `formatJalaliInput(date: CivilDate): string`, `toRequestDate(value?: string): string | undefined`, `effectiveDateBound(manualFrom?: string, manualTo?: string, preset?: ReviewDatePreset, now?: Date): { dateFrom?: string; dateTo?: string }`, `validateReviewDateFilters(filters: Pick<ReviewCenterFilters, "dateFrom" | "dateTo" | "sendFrom" | "sendTo">): Array<{ field: "occurrenceFrom" | "occurrenceTo" | "sendFrom" | "sendTo" | "occurrenceRange" | "sendRange"; message: string }>`.
- `toOversightFilters(filters, mode, organizationId?, geometry?: OversightGeometry): OversightListFilters`:
  - `includeMap: true`, `sort: "queue"`, `limit: 10`;
  - `reviewStatus` = selected allowed status or mode's allowed statuses;
  - `scopeReviewStatus` = mode's allowed statuses always;
  - `groupKeys` = `["accident"]` for `mode === "map"`, otherwise `filters.groupKeys`;
  - `scopeGroupKeys` = `["accident"]` only for `mode === "map"`;
  - `number`, `accidentTypes`, `collisionTypes`, `officerIds`, `travelDirection`, resolved occurrence `dateFrom`/`dateTo`, resolved `sendFrom`/`sendTo`, `geometry` when supplied;
  - invalid manual dates omitted; presets intersected with manual occurrence/send bounds; inverted manual ranges passed through as-is.

- [ ] **Step 1: Add failing assertions to `review-center.test.mjs`**

- Mode scopes: `parseReviewCenterSearch("status=approved&type=accident", "map")` has no `status`/`groupKeys` and page 1; `toReviewCenterQuery` with `mode="map"` omits status/type while round-tripping number/severity/collision/officer/direction/send dates/presets; queue/archive round-trip unchanged.
- New query parsing: `severity=فوتی,جرحی` → `accidentTypes: ["فوتی","جرحی"]`; `collision=رگباری`; `officer=id1,id2`; `direction=WEST` preserved and `direction=NORTH` dropped; `eventPreset=30` preserved and `eventPreset=10` dropped; number trimmed; empty values omitted.
- Jalali: `parseJalaliInput("۱۴۰۵/۰۸/۲۸")` equals `{ year: 2026, month: 11, day: 19 }`; `formatJalaliInput({ year: 2026, month: 11, day: 19 })` equals `"1405/08/28"`; invalid `"1405/12/30"`/`"abc"` → null; `toRequestDate("۱۴۰۵/۰۸/۲۸")` = `"2026-11-19"`.
- Presets: with `now = new Date(2026, 10, 19)`, `effectiveDateBound(undefined, undefined, "7", now)` gives `dateFrom: "2026-11-13"`; manual `dateFrom` later than preset wins (`max`); manual earlier than preset is raised to preset; preset has no upper bound; invalid manual text is ignored; manual `to` bounds remain; inverted manual pair is returned as-is so backend matches nothing.
- Warnings: invalid labels produce «زمان وقوع از نامعتبر است.», «زمان وقوع تا نامعتبر است.», «ارسال از نامعتبر است.», «ارسال تا نامعتبر است.»; inverted occurrence and send pairs each produce «تاریخ «از» باید پیش از تاریخ «تا» باشد.»; preset-derived inversion produces no warning.
- `toOversightFilters` for each mode: map mode returns fixed accident scope with `scopeReviewStatus`/`scopeGroupKeys`, queue/archive omit `scopeGroupKeys`, geometry passed through only when supplied, presets resolved, `includeMap: true`.

- [ ] **Step 2: Run and verify failure**

Run: `python3 .workbuddy-ai/tools/review-center-test.py`
Expected: FAIL (new modes/exports missing).

- [ ] **Step 3: Implement `review-queue.ts`**

Implement the mode scope, filter fields, query parse/serialize, pure Jalali conversion (standard Jalaali algorithm; no new dependencies), preset intersection and warnings, and `toOversightFilters` as specified. Keep existing queue/archive behaviour for unset inputs.

- [ ] **Step 4: Verify**

Run: `python3 .workbuddy-ai/tools/review-center-test.py`
Expected: PASS.

### Task 7: Location scope helpers in `review-edit.ts`

**Files:**
- Modify: `front/src/utils/review-edit.ts`
- Modify: `.workbuddy-ai/tools/review-edit.test.mjs`

**Interfaces:**
- `LOCATION_SCOPE_KEYS = ["location", "travel_direction", "laneId"] as const`
- `locationScopePatch(source: ReportSource, baseline: ReportDetailDoc, draft: ReportDetailDoc): ReviewPatch`
- `locationScopeDirty(source, baseline, draft): boolean`
- `restoreLocationScope(source, baseline, draft): ReportDetailDoc`
- `directionChoices(current?: string): Array<{ value: string; label: string }>`
- `validateLocationDraft(source: ReportSource, draft: ReportDetailDoc): string | null`

- [ ] **Step 1: Add failing assertions to `review-edit.test.mjs`**

- `locationScopePatch` contains a changed `location` and changed `travel_direction` but not other changed fields (e.g. `dead_count`); accident `laneId` change appears when `draft.lane` differs from baseline `lane`; report has no `laneId` key in the patch.
- `locationScopeDirty` false when only non-location fields changed, true when location/direction/lane changed.
- `restoreLocationScope` restores `location`, `travel_direction` and (accident) `lane` from baseline while keeping another unsaved edit (e.g. `dead_count`) intact, and does not mutate inputs.
- `directionChoices()` returns the two canonical Persian values «اهواز به بندر امام» / «بندر امام به اهواز»; `directionChoices("محور شرق")` appends `{ value: "محور شرق", label: "محور شرق" }`; canonical current is not duplicated.
- `validateLocationDraft` returns null for a valid rounded Point and non-empty direction; returns «مختصات مکانی نامعتبر است» for missing or out-of-range location.

- [ ] **Step 2: Run and verify failure**

Run: `python3 .workbuddy-ai/tools/review-edit-test.py`
Expected: FAIL (new exports missing).

- [ ] **Step 3: Implement the helpers**

Reuse `buildReviewPatch`, `cloneValue`, `isPoint`. `restoreLocationScope` produces a new draft via `cloneReportForDraft`-style clone where only the location scope doc fields come from baseline (`location`, `travel_direction`, and for accident `lane`). `validateLocationDraft` validates `draft.location` with `isPoint` (which rejects null/undefined) and returns the Persian error otherwise.

- [ ] **Step 4: Verify**

Run: `python3 .workbuddy-ai/tools/review-edit-test.py`
Expected: PASS.

### Task 8: Map components and date field

**Files:**
- Create: `front/src/components/patrol/map/ReviewMap.tsx`
- Create: `front/src/components/patrol/map/ReviewMapClient.tsx`
- Create: `front/src/components/patrol/map/ReviewMapPanel.tsx`
- Create: `front/src/components/patrol/PatrolDateField.tsx`

**Interfaces:**
- `ReviewMap` props: `{ points, selectedId?, onSelect?, onOpen?, onClusterOpen?, onSameLocationOpen?, shape?, onShapeChange?, fitKey?, centerPoint?, drawingEnabled?, picker?, pickedPoint?, onPick?, layer, onLayerChange, mapKeys, retryToken, onLayerStatus?, onOpenSettings?, interactive?, heightClass? }` (default `heightClass = "h-[520px]"`). `onClusterOpen(points)` and `onSameLocationOpen(points)` are called when a cluster/point needs the list dialog instead of zooming. It renders a sized wrapper div and dynamically loads `ReviewMapClient` with `ssr:false`.
- `ReviewMapClient` (default export) renders `<MapContainer className="h-full w-full" ...>`; tile layer from `tileUrl(layer, mapKeys)` keyed by `${layer}:${retryToken}`; markers/clusters from `groupMarkers`; drawing and selection overlays; keyboard controls; zoom/draw/fit/focus/layer controls; `picker` mode emits a rounded GeoJSON point via `onPick`.
- `ReviewMapPanel` props: `{ mode, rows, points, map, total, shape, onShapeChange, selectedId?, onSelect, onOpen, loading? }`; owns layer state (default `"osm"`), map keys, layer status/retry token, settings dialog, and cluster/location list dialogs.
- `PatrolDateField` props: `{ name, label, value?, onChange(value?: string): void, placeholder?, disabled? }`; uses `react-multi-date-picker` with `persian`/`persian_fa`, emits `YYYY/MM/DD` Latin digits.

- [ ] **Step 1: Write the map-surface assertion update**

Extend `.workbuddy-ai/tools/map-surface-test.py` to require `front/src/components/patrol/map/ReviewMapClient.tsx` and `ReviewMap.tsx`: assert the client's `<MapContainer` tag contains `h-full` and `w-full` and has no fixed height class or inline height, and that `ReviewMap.tsx` renders the client inside a wrapper carrying `heightClass`. Run `python3 .workbuddy-ai/tools/map-surface-test.py` and expect FAIL (files missing).

- [ ] **Step 2: Implement `ReviewMapClient.tsx`**

Use `react-leaflet` (`MapContainer`, `TileLayer`, `Marker`, `Polygon`, `useMap`, `useMapEvents`) and `leaflet` `divIcon`. Structure:
- `TileLayer` `url={tileUrl(layer, mapKeys) ?? ...}` (only when non-null), `tileSize={TILE_SIZE}`, `minZoom={MIN_ZOOM}`, `maxZoom={MAX_ZOOM}`, `attribution` from layer config; `eventHandlers` track tile loading/load/tileerror per layer and report `"loading" | "ready" | "partial" | "error"` through `onLayerStatus` (per-layer state; a map.ir failure never marks OSM).
- `MapController` child inside `MapContainer` wired with `useMap`: applies `centerPoint`/`fitKey`/`selectedId` (focus selected at zoom ≥ 10.5), exposes fit-to-points (`boundsForPoints`, fallback center/zoom 5), keyboard handlers on the wrapper (`Arrow*` pan by 55 px, `+`/`=`/`-` zoom ±1 clamped, `Home` fit, `Escape` cancels draw and closes menus), and click picking in `picker` mode (`roundCoordinate` on lat/lng, emit GeoJSON Point).
- Markers: compute `groupMarkers` over the valid point locations at current zoom; recompute on `zoomend`/`moveend`, points change and resize. Cluster `divIcon` shows count with aria-label `N گزارش نزدیک به هم؛ برای بزرگ‌نمایی یا انتخاب کلیک کنید`; click zooms to centroid when `canZoomSeparate`, otherwise calls cluster dialog callback. Single marker `divIcon` uses `pinColor(pinTone(point))`, aria-label `${number} · ${type}`; click selects, double-click opens; selected marker gets a visible focus ring and an accessible open control.
- Drawing: menu items «ترسیم چندضلعی», «ترسیم مستطیل», «ترسیم دایره», «ویرایش محدوده» (enabled only with `shape`; clears current shape and starts same mode), «حذف محدوده ترسیم‌شده». While drawing disable map dragging; pointer events convert `latlng` through `project` into `draftToShape`; polygon click adds vertex / double-click finishes, rectangle and circle drag from start to current; finish requires ≥3 polygon points else toast «برای انتخاب محدوده چندضلعی حداقل سه نقطه مشخص کنید.»; success toast «فیلتر مکانی اعمال شد.»; clear toast «محدوده انتخابی حذف شد.» and calls `onShapeChange(null)`; Escape cancels.
- Overlays: selection/draft shape converted via `shapeToGeoJsonPolygon` (or draft conversion) to Leaflet `Polygon` lat/lng positions.
- Controls: zoom in/out ±1 clamped to `[MIN_ZOOM, MAX_ZOOM]`, «نمایش موقعیت انتخاب‌شده» (zoom ≥10.5), «نمای کامل مسیر» (fit points / fallback), layer menu radio list (available switchable; Google disabled with «نیازمند دسترسی» and reason) plus «تنظیم دسترسی نقشه» calling `onOpenSettings`.
- Ensure no fixed height on `MapContainer`; wrapper owns height.

- [ ] **Step 3: Implement `ReviewMap.tsx`, `ReviewMapPanel.tsx`, `PatrolDateField.tsx`**

- `ReviewMap.tsx`: dynamic client import and wrapper `<div className={`${heightClass} overflow-hidden rounded-xl border border-line relative`}>`.
- `PatrolDateField.tsx`: `DatePicker` value parse/format with `parseJalaliInput`/`formatJalaliInput`; input `dir="ltr"`, placeholder default `"۱۴۰۵/۰۸/۲۸"`, clear button.
- `ReviewMapPanel.tsx`:
  - header «نقشه گزارش‌ها» + «N موقعیت» (`points.length.toLocaleString("fa-IR")`), layer status text/retry button «تلاش دوباره» (increments retry token; each layer retry only remounts its tile layer), settings dialog triggered via map's `onOpenSettings` (copy/fields/links/submit per spec; calls `setMapKeys`, toast «تنظیمات نقشه اعمال شد.», re-selects active non-OSM layer when now available).
  - legend per mode: queue → «تأییدنشده»; archive → all four tones; map → «تصادف با آسیب» + «تصادف بدون آسیب».
  - counters: «کل گزارش‌ها» = `map?.scopeTotal ?? 0`, «منطبق با فیلترها» = `total`, «در محدوده انتخابی» = `shape ? points.length.toLocaleString("fa-IR") : "—"`.
  - dialogs via portal with `useScrollLock`, `z-[100000]`, Escape close, title «گزارش‌های این محدوده» or «گزارش‌های این موقعیت», rows showing number + type + pin colour; click selects/opens; cluster dialog receives cluster markers, location dialog receives points at same coordinates.
  - passes shape changes up and fires toasts on draw finish/clear (or map does; keep one owner — panel emits toast text from callbacks).
- Use `react-hot-toast` (`import toast from "react-hot-toast"`, already a project dependency) for «فیلتر مکانی اعمال شد.», «محدوده انتخابی حذف شد.», «برای انتخاب محدوده چندضلعی حداقل سه نقطه مشخص کنید.» and «تنظیمات نقشه اعمال شد.»; keep all Persian copy from spec verbatim.

- [ ] **Step 4: Typecheck and map-surface check**

Run: `cd front && ./node_modules/.bin/tsc --noEmit -p tsconfig.json`
Run: `python3 .workbuddy-ai/tools/map-surface-test.py`
Expected: typecheck clean for new files; map-surface passes.

### Task 9: Filters, view integration, map route and nav

**Files:**
- Modify: `front/src/components/patrol/ReviewQueueFilters.tsx`
- Modify: `front/src/components/patrol/ReviewCenterView.tsx`
- Modify: `front/src/components/patrol/ReviewQueueTable.tsx`
- Create: `front/src/app/patrol-manager/map/page.tsx`
- Modify: `front/src/utils/patrol-manager-routes.ts`
- Modify: `front/src/utils/panel-nav.ts`
- Modify: `.workbuddy-ai/tools/panel-routing.test.mjs` (and test assertions as needed)

**Interfaces:**
- `ReviewQueueFilters` props add `onShapeReset?: () => void` and `shapeActive?: boolean`; renders:
  - status cards only for queue/archive;
  - «شماره گزارش» input (placeholder «شماره گزارش را وارد کنید»);
  - multi checkbox menus with «همه» for نوع گزارش (queue/archive only), نوع تصادف (فوتی/جرحی/خسارتی), نوع برخورد (from `collision_type.gets`), مأمور گشت (from `getPatrolOfficers`); option load failures show a note and keep selected values;
  - single-select جهت آزادراه («همه جهت‌ها», «اهواز به بندر امام», «بندر امام به اهواز»);
  - collapsible «بازه‌های زمانی» with fieldsets «تاریخ وقوع» and «تاریخ ارسال», each with «از تاریخ» / «تا تاریخ» `PatrolDateField`s and a preset select («همه تاریخ‌ها», «یک هفته اخیر», «یک ماه اخیر», «یک سال اخیر»); warnings rendered in `#date-filter-warning` with `role="status"`;
  - reset «پاک‌کردن فیلترها» clears every filter, presets and active shape (`onShapeReset`) and returns focus to the number input.
- `ReviewQueueTable` props `{ rows, selectedId?, onSelect?(id), onOpen?(row) }`; desktop and mobile rows clickable/selectable with `tabIndex=0`, `aria-selected`, Enter/Space select, double-click/Enter open. Existing link/columns preserved.
- `ReviewCenterView`:
  - `MODE_COPY` adds `map` with title «نقشه تصادفات» and description;
  - map mode fetches with `includeMap` and renders header + filters + `ReviewMapPanel` only (no table, no status cards, no نوع گزارش filter);
  - queue/archive render filters then on `lg` a grid with table + sticky map panel; stacked below `lg`;
  - owns `selectedId`, shape state (temporary, not URL), `map` state from response; resets selectedId when it leaves filtered rows or filters/page change; row click selects + scrolls selected row into view; marker click selects + focuses map; double-click or «مشاهده» opens via `reportDetailHref(patrolManagerRoutes.root(), id, source)`; waiting reports keep Phase 1 auto-start-on-open (existing `shouldAutoStartReview` path);
  - passes `toOversightFilters(filters, mode, orgId, shape ? shapeToGeoJsonPolygon(shape) : undefined)`; shape reset sets page 1; fetch on shape change;
  - `replaceQuery` calls `toReviewCenterQuery(next, mode)`.
- `patrolManagerRoutes.map()` returns `"/patrol-manager/map"`; page renders `ReviewCenterView mode="map"`; nav adds `{ href: "/patrol-manager/map", label: "نقشه تصادفات", icon: "map" }` in the بررسی section of `PATROL_MANAGER_NAV`.

- [ ] **Step 1: Update panel routing assertions first**

Update `.workbuddy-ai/tools/panel-routing.test.mjs`/test to expect the map route builder and nav href; run `python3 .workbuddy-ai/tools/panel-routing-test.py` and confirm it fails before the route/nav task is complete.

- [ ] **Step 2: Implement filters and table**

Implement `ReviewQueueFilters.tsx` extension and `ReviewQueueTable.tsx` selection/open props. Use existing `FilterPill`, `MyInput`, `getPatrolOfficers` action, and `collision_type.gets`; do not introduce new dependencies. Use a small checkbox popover component inside the file for multi-select groups.

- [ ] **Step 3: Implement view, page, routes and nav**

Wire `ReviewCenterView.tsx`, `ReviewQueueTable.tsx`, `ReviewMapPanel.tsx`, shape state and request effect. Create `front/src/app/patrol-manager/map/page.tsx` (client page rendering `ReviewCenterView` mode map, wrapped as sibling pages). Update route builder and `panel-nav.ts`.

- [ ] **Step 4: Verify**

Run: `python3 .workbuddy-ai/tools/panel-routing-test.py`
Run: `python3 .workbuddy-ai/tools/review-center-test.py`
Run: `cd front && ./node_modules/.bin/tsc --noEmit -p tsconfig.json`
Expected: panel routing passes; review-center passes; typecheck clean.

### Task 10: Case location workflow

**Files:**
- Modify: `front/src/components/patrol/editor/ReviewCaseEditor.tsx`
- Modify: `front/src/components/patrol/ReportDetail.tsx`
- Create: `front/src/components/patrol/editor/ReviewLocationCard.tsx`
- Modify: `front/src/components/patrol/editor/BasicFieldsEditor.tsx`

**Interfaces:**
- `ReviewEditorController` adds `saveLocation: () => Promise<boolean>`, `cancelLocation: () => void`, `locationDirty: boolean`, `locationEditing: boolean`, `setLocationEditing: (editing: boolean) => void`, and `locationError: string | null`.
- `ReviewCaseEditor`:
  - `saveLocation()`: refuse while `savingRef`, validate with `validateLocationDraft(source, draft)`, build `locationScopePatch(source, report, draft)`, empty patch sets error «تغییری برای ذخیره وجود ندارد.» and returns false; send only that patch through existing `reviewUpdate` / `reviewUpdateIncidentReport` with `expectedUpdatedAt`, single-flight with global save; success sets `locationEditing=false`, toast «موقعیت جدید ذخیره شد.», `onRefresh()`; failures surface via `getPatrolErrorMessage`.
  - `cancelLocation()`: restore location scope via `restoreLocationScope`, set `locationEditing=false`, reset map view, toast «تغییرات ذخیره‌نشده موقعیت لغو شد.»; other draft edits remain.
  - `locationDirty` from `locationScopeDirty`; when `locationEditing` is true and not `canEditFields`, do not enter edit mode.
- `ReviewLocationCard` props `{ report, source, editor }`: when editor present renders editable rail card; otherwise `ReportDetail` keeps `ExpandableReportMap` for org/read-only.
  - Read-only (no editor or `canEditFields` false): existing computed map/preview and values; buttons hidden except «اصلاح موقعیت مکانی» shown disabled/locked notice when `!canEditFields`.
  - Editing allowed (`canEditFields`): button «اصلاح موقعیت مکانی» sets `locationEditing` and toasts «برای اصلاح موقعیت، روی نقطه موردنظر نقشه کلیک کنید و سپس ذخیره موقعیت را بزنید.»; locked click toast «اصلاح موقعیت مکانی در وضعیت فعلی پرونده مجاز نیست.» and does not enter editing.
  - Map: single-point `ReviewMap` with same layer/settings/status/retry; `picker` enabled while `locationEditing`; click sets draft `location` to GeoJSON Point with `roundCoordinate` on lat/lng, updates LTR coordinate inputs (via existing `parseLocationInput`/formatting), centers marker; controls «بزرگ‌نمایی», «کوچک‌نمایی», «نمایش موقعیت گزارش» (reset view to draft location at zoom 14.5 or fallback), coordinate inputs.
  - «جهت حرکت» select uses `directionChoices(draft.travel_direction)` mapping to `travel_direction`; accident only «خط / باند» select from existing `position` lookup (maps to `laneId`, reading draft `lane`; disabled when not editing).
  - «ذخیره موقعیت» and «لغو جابه‌جایی» visible only while `locationEditing`; disabled when locked/saving; call editor functions. Show `locationError` notice.
- `BasicFieldsEditor`: remove its `LocationFields` pair, «مسیر عبور»/«جهت حرکت» input and accident `position`/lane controls from both accident and report forms; keep all other fields and read-only renderings without duplicate location/direction/lane.

- [ ] **Step 1: Add failing location-card assertions to `map-surface-test.py`**

Extend `.workbuddy-ai/tools/map-surface-test.py`: assert `front/src/components/patrol/editor/ReviewLocationCard.tsx` exists, `ReportDetail.tsx` imports and renders `ReviewLocationCard` when `editor` is present, and `BasicFieldsEditor.tsx` no longer contains `<LocationFields` or `editor-travel-direction`. Run the tool and expect FAIL.

- [ ] **Step 2: Implement controller extension in `ReviewCaseEditor.tsx`**

Add state `locationEditing`, `locationError`, `locationDirty` (from `locationScopeDirty`), functions above, and include the new fields in `ReviewEditorController`. Ensure global `saveFirst`/`sendPatch` and `saveLocation` share `savingRef` and do not overlap. Toasts: use `react-hot-toast` (`import toast from "react-hot-toast"`, already a project dependency) for «موقعیت جدید ذخیره شد.», «تغییرات ذخیره‌نشده موقعیت لغو شد.», «برای اصلاح موقعیت، روی نقطه موردنظر نقشه کلیک کنید و سپس ذخیره موقعیت را بزنید.» and «اصلاح موقعیت مکانی در وضعیت فعلی پرونده مجاز نیست.»; empty save stays inline `locationError` «تغییری برای ذخیره وجود ندارد.».

- [ ] **Step 3: Implement `ReviewLocationCard.tsx` and wire `ReportDetail.tsx`**

Replace the rail section for `editor` with `ReviewLocationCard`; keep `ExpandableReportMap` for non-editor surfaces. Use `ReviewMap` in picker mode with local selected point/marker and layer state. Ensure map height on wrapper.

- [ ] **Step 4: Remove duplicate fields from `BasicFieldsEditor.tsx` and verify**

Run: `cd front && ./node_modules/.bin/tsc --noEmit -p tsconfig.json`
Run: `python3 .workbuddy-ai/tools/review-edit-test.py`
Run: `python3 .workbuddy-ai/tools/map-surface-test.py`
Expected: clean.

### Task 11: Full Phase 3 verification and audit

**Files:** no code changes unless a gate fails.

- [ ] **Step 1: Backend format/check and DB tests one file at a time**

Run:
```bash
cd back
deno check mod.ts
deno test -A test/oversight-list-test.ts
deno test -A test/oversight-review-bulk-test.ts
deno test -A test/review-edit-test.ts
deno test -A test/review-edit-policy-test.ts
```
Expected: all pass.

- [ ] **Step 2: Frontend pure and invariant checks**

Run:
```bash
python3 .workbuddy-ai/tools/review-center-test.py
python3 .workbuddy-ai/tools/review-map-geo-test.py
python3 .workbuddy-ai/tools/review-edit-test.py
python3 .workbuddy-ai/tools/audit-frontend-actions.py
python3 .workbuddy-ai/tools/panel-routing-test.py
python3 .workbuddy-ai/tools/map-surface-test.py
python3 .workbuddy-ai/tools/theme-audit.py
```
Expected: all pass.

- [ ] **Step 3: Frontend typecheck and lint**

Run:
```bash
cd front
./node_modules/.bin/tsc --noEmit -p tsconfig.json
./node_modules/.bin/next lint
```
Expected: typecheck clean; lint only the three pre-existing warnings (`TemporalTotalReasonChart.tsx`, `SeedTrafficZonesModal.tsx`, `select-styles.ts`).

- [ ] **Step 4: Confirm model boundary and declarations**

Run:
```bash
git diff --exit-code -- back/models
cmp -s back/declarations/selectInp.ts front/src/types/declarations/selectInp.ts
```
Expected: both exit 0.

- [ ] **Step 5: Report limitations with the implementation summary**

Report exactly the spec's limitation rows: archive `rejected` unavailable (no review rejected status; sync-rejected rows in table only and excluded from map points), no location audit «اصلاح موقعیت» (model action enum), circle approximated as 32-vertex server polygon, map keys session-memory only, no silent point cap.
