# Patrol Review Map — Design

Date: 2026-12-23
Status: proposed for approval
Scope: Phase 3 of the patrol review center — map and spatial selection, map services,
location correction (US-005, US-006, US-007; FR-005, FR-006, FR-007; BR-006, BR-008,
VR-003, VR-004).

## Context

Phase 1 delivered the queue, archive and source-aware case page. Phase 2 delivered
review-scoped case editing over existing stored fields. The roadmap
(`docs/superpowers/plans/2026-12-23-patrol-review-center-queue-case.md:34`) assigns
Phase 3 the map surface of the review center:

- FR-005 — map and selection: reports with coordinates as points beside the queue /
  archive table, geometry filter ANDed with the other filters, counters.
- FR-006 — map services: OSM default, map.ir with a session key, Google satellite
  disabled for this deployment, per-layer loading/error/retry, layer settings.
- FR-007 — location correction in the case: pick from the map, round to six decimals,
  set direction/lane, save or cancel the location scope separately from the case draft.

The project constraint stands: **`back/models/*` is not changed**. Every mapping below
uses fields that already exist. The spec's prototype vocabulary does not always match
the stored data, so the mappings are settled here, not improvised per component:

| Spec concept (ch. 19/25) | Stored field used | Notes |
| --- | --- | --- |
| نوع گزارش (type) | `groupKeys` (`accident` or form definition id) | Existing filter; «خرابی تجهیزات» forms are `incident_report` rows |
| نوع تصادف / شدت (`severity`) | accident `type.name` (`typeId`) | Values `خسارتی`, `جرحی`, `فوتی`; stored «فوتی در صحنه» normalises to «فوتی». Not `incident_severity` (its names are `کم/متوسط/زیاد/بحرانی`) |
| نوع برخورد (`collision`) | accident `collision_type.name` (`collisionTypeId`) | Accident-only relation |
| مأمور گشت (`officer`) | `officer._id` (`officerIds`) | Existing filter |
| جهت آزادراه (`direction`) | `travel_direction`, fallback QA `dynamic_answers` direction answer | Canonical values `WEST` = «اهواز به بندر امام», `EAST` = «بندر امام به اهواز». Mobile stores `origin - destination` (`road.snapPointToRoad`), QA form stores «… به …» |
| ردشده (rejected) | `sync_status: "rejected"` | Models have no review `rejected` status (Phase 2 settled FR-016). Sync-rejected rows stay in the table and are excluded from map points, matching «ردشده فقط در جدول و جزئیات» |
| Pin tones | review status + source + `facility_damage_dtos` | See §Backend / map points |

Archive scope remains `approved` + `completed`: the review workflow has no `rejected`
status, so an archive `rejected` card/list is not representable without a model
change and stays unavailable (same decision as FR-016).

## Approaches considered

1. **react-leaflet tiles/pan/zoom plus an owned marker/cluster/shape overlay and one
   pure geometry module (chosen, approved by the user).**
   `MapContainer` provides tiles, dragging, wheel and zoom for free. Everything the
   spec pins down — Web Mercator projection with latitude clamp ±85.05112878 and
   longitude wrap, inclusive rectangle bounds, Euclidean circle in projected space,
   polygon ray cast, 31 px all-member clusters, the +1.5 zoom separation test — lives
   in `front/src/utils/review-map-geo.ts` and is tested without Leaflet. Markers and
   clusters are positioned from that module; drawn shapes become GeoJSON polygons sent
   to the backend.
2. Leaflet-draw / markercluster plugins. Rejected: already-installed plugins do not
   implement the spec's pixel clustering rule (all members within 31 px; separation
   check at zoom +1.5) or its projected-space circle, and testing plugin internals
   gives no parity evidence.
3. A schematic canvas like the prototype demo. Rejected: ch. 8 requires real tile
   services, per-layer failure and retry, and map.ir/OSM switching; ch. 8 explicitly
   says Leaflet is not part of the contract, so the engine is an implementation choice,
   not a requirement to copy the prototype's rendering code.

## Goals

- Queue, archive and a dedicated «نقشه تصادفات» view show report points and the table
  from one request, with row ↔ point selection sync, double-click/open to the case,
  keyboard operation, and counters.
- Spatial selection (polygon, rectangle, circle, redraw, clear) filters the server so
  rows, total, status counts and stats agree; geometry is ANDed with every other
  filter; points without coordinates disappear once a shape is active.
- Layer menu with OSM (default), map.ir (session key), Google satellite (disabled with
  reason), settings dialog, per-layer status and retry.
- Spec filter set on the map surfaces: number, type, severity, collision, officer,
  direction, occurrence/send Jalali text dates with presets and warnings, status
  (queue/archive), geometry.
- Case location workflow: pick on the map (6-decimal rounding), direction/lane,
  separate «ذخیره موقعیت» / «لغو جابه‌جایی» scope, read-only gating.

## Non-goals

- Any change to `back/models/*`, new collections, or a parallel map store.
- Review reject status (FR-016), sketch fields, case-editing features from Phase 2.
- Analysis pages (Phase 4) — only the map view and queue/archive map are in scope.
- Table sorting changes beyond Phase 1 (selection/double-click are added; columns and
  links keep their Phase 1 behaviour).
- Server-side tile proxy or storing map keys in the database.
- Audit rows for location edits: `review_history.action` is a model enum with review
  transitions only (`accident_review_action_array` /
  `incident_report_review_action_array`); writing a «اصلاح موقعیت» audit entry would
  require a model change and is therefore unavailable.

## Backend design

### Filter schema (`back/src/incident_report/oversight/filterStruct.ts`)

Add to `oversightFilterStruct()` (shared by list and stats, so the statistics above
the table keep describing the same population):

```ts
number: optional(string()),                    // raw report-number text, all tokens
accidentTypes: optional(array(string())),      // accident type.name values
collisionTypes: optional(array(string())),     // accident collision_type.name values
travelDirection: optional(enums(["WEST", "EAST"])),
sendFrom: optional(string()),                  // reported_at, local inclusive day
sendTo: optional(string()),
geometry: optional(geoJSONStruct("Polygon")),  // imported from @model
```

Existing fields keep their meaning: `dateFrom` / `dateTo` are the **occurrence**
window (`sort_at`, which is `date_of_accident` on accidents and `occurred_at` with
`reported_at` fallback on reports), `groupKeys` is the report kind, `officerIds` is
the officer filter. The map surfaces send the spec's labels for these existing fields.

List-only additions in `getOversightList.val.ts` (never in `oversightFilterStruct`,
because stats has no paging or map and its strict `set` validation would reject them):

```ts
includeMap: optional(boolean()),               // skip map work for OrgReportsView callers
scopeReviewStatus: optional(array(incident_report_review_status_emums)),
scopeGroupKeys: optional(array(string())),
```

`includeMap: true` makes the act return `map`. `scopeReviewStatus` /
`scopeGroupKeys` define the unfiltered population behind «کل گزارش‌ها» (the mode's
scope); they affect only `map.scopeTotal`, never `rows`, `total`, `statusCounts` or
stats.

Polygon validation: `geoJSONStruct("Polygon")` checks the shape, but not a valid
ring. Export `assertValidGeometryFilter(geometry)` from `pipeline.ts` (or `filters.ts`),
called by both list and stats fns after reading `set`: each ring must have at least 4
positions, be closed (first equals last), and hold finite longitudes in `[-180, 180]`
and latitudes in `[-90, 90]`. Failure throws the Persian validation message
«محدوده انتخابی معتبر نیست.» instead of a Mongo error.

### Pipeline (`back/src/incident_report/oversight/pipeline.ts`)

`OversightRowFilters` gains `numberTokens?: string[]` (internal, produced by a new
`normalizeNumberTokens(raw)` helper), `accidentTypes`, `collisionTypes`,
`travelDirection`, `sendFrom`, `sendTo`, `geometry`. Both fns call
`prepareOversightFilters(set)` which splits/normalises `number` and validates
`geometry`, so the list and stats cannot drift.

- **Report number.** `normalizeReportNumber(value)` mirrors the prototype's
  `normalized`: Persian/Arabic digits → ASCII, ASCII lowercase, `ي` → `ی`, `ك` → `ک`,
  ZWNJ → space, trim. Input is split on whitespace; every token must appear in the
  row's normalised identifier. The pipeline adds one `$addFields` stage (only when
  tokens exist) computing `report_number_norm` over `report_id` (falling back to
  `serial` string) with `$translate`/`$replaceAll`/`$trim`, then ANDs one escaped
  `$regexMatch` `$expr` per token (`escapeRegex` on input, `options: "i"`). This keeps
  literal matching and makes Persian-digit or ZWNJ variants match.
- **Accident-only filters.** `accidentTypes` and `collisionTypes` close the report
  branch (`form_definition_id: { $in: [] }`) and match only the accident branch.
  `type.name` is normalised with `$replaceAll: [" در صحنه", ""]` + trim so a stored
  «فوتی در صحنه» matches «فوتی»; `collision_type.name` is trimmed. Values within a
  group are ORed, groups are ANDed. `incident_severity` is never mixed in.
- **Direction.** Shared match over both models: `$or` of
  - `travel_direction` matching a generated regex for the canonical pair
    (`اهواز` + separator `به|تا|-|–|—` + `بندر\s*امام`, or the reverse for `EAST`,
    with `ی/ي` and `ک/ك` tolerance), and
  - `dynamic_answers: { $elemMatch: { question_key: /(^|\.)direction$/, $or: [ { value: <regex> }, { answer_name: <regex> } ] } }`
    for legacy QA accident snapshots whose direction answer was never bound to
    `travel_direction`.
- **Occurrence and send dates.** `dateFrom`/`dateTo` keep the existing `sort_atRange`
  (local day bounds via `moment(...).startOf("day")` / `.endOf("day")`).
  `sendFrom`/`sendTo` get the same range helper over `reported_at`. Both can be
  present and are ANDed; empty means no bound on that side.
- **Geometry.** `sharedMatch` adds
  `location: { $geoWithin: { $geometry: filters.geometry } }`. Both collections have
  a `2dsphere` index on `location`. Because it lives in `sharedMatch`, list rows,
  `total`, `statusCounts` (which drops only `reviewStatus`) and `getOversightStats`
  all honour it; documents without a valid `location` are excluded by `$geoWithin`
  automatically. No shape → no clause.
- **Existing filters** (`syncStatus`, `officerIds`, `appVersions`, `unlinkedOnly`,
  `search`, `reviewStatus` with the legacy missing-status branch, `groupKeys`) are
  unchanged.

### List result and map points (`getOversightList.fn.ts`)

Return shape:

```ts
{
  rows: OversightRow[],
  total: number,
  statusCounts: Record<string, number>,
  map?: {
    scopeTotal: number,
    points: OversightMapPoint[],
  },
}
```

- `rows`, `total`, `statusCounts`: unchanged pipeline, now with the new filters.
- **`map.points`** (only when `includeMap`): same `oversightMatchStages(scope,
  filters)` (so it respects the selected status and geometry), then
  `{ $match: { sync_status: { $ne: "rejected" }, "location.coordinates.0": { $exists: true } } }`,
  sort `{ sort_at: -1, _id: -1 }`, and a compact projection:

  ```ts
  {
    _id: 1, source: 1, report_id: 1, serial: 1,
    group_key: 1, group_title: 1, group_icon: 1,
    location: 1, review_status: 1, sync_status: 1,
    "type._id": 1, "type.name": 1,
    has_facility_damage: {
      $cond: [
        { $eq: ["$source", "accident"] },
        { $gt: [{ $size: { $ifNull: ["$facility_damage_dtos", []] } }, 0] },
        false,
      ],
    },
  }
  ```

  Pin tone is derived on the client from this projection: queue / not
  approved-or-completed → `#687b8c` («تأییدنشده»); approved/completed accident with
  facility damage → `#c53f56` («تصادف با آسیب»); approved/completed accident without
  → `#c46b2d` («تصادف بدون آسیب»); approved/completed non-accident report →
  `#ab790c` («خرابی تجهیزات»). That maps all four prototype colours onto stored
  data without inventing fields.
- **`map.scopeTotal`** (only when `includeMap`): run `oversightMatchStages(scope,
  { reviewStatus: scopeReviewStatus, groupKeys: scopeGroupKeys })` + `$count`, i.e.
  the mode's scope with no user filters. When `scopeReviewStatus` is absent, fall back
  to `total`. `scopeGroupKeys` absent means no kind restriction.
- All four aggregations (rows+total facet, status counts, map points, scope count)
  run in parallel through the same raw collection driver the act already uses.

### Row projection

`ROW_PROJECTION` adds `"collision_type._id": 1`, `"collision_type.name": 1`,
`travel_direction: 1` (and keeps existing fields) so the table can show collision
details and selected-row summaries. No model field changes.

### Declarations

`oversightFilterStruct` / `getOversightList` schema changes require regenerating
`back/declarations/selectInp.ts` (`TYPE_GENERATION=true SERVER_PORT=14098 deno run -A
./mod.ts`) and copying it to `front/src/types/declarations/selectInp.ts`. No act is
added or removed; `audit-frontend-actions.py` must still resolve everything.

## Frontend design

### Pure modules

**`front/src/utils/review-map-geo.ts`** — all spatial rules, no Leaflet import:

- Constants: `TILE_SIZE = 256`, `MIN_ZOOM = 5`, `MAX_ZOOM = 19`,
  `CLUSTER_DISTANCE = 31`, `CLUSTER_ZOOM_STEP = 1.5`, `MAX_MERCATOR_LAT =
  85.05112878`, `CIRCLE_SEGMENTS = 32`, `FALLBACK_CENTER = { lat: 32.4279, lng: 53.688 }`.
- `project(lat, lng)` → normalised Web Mercator `{ x, y }` in `[0,1]` with latitude
  clamped to ±85.05112878; `unproject({x, y})` → `{ lat, lng }` with longitude wrapped
  (`wrapUnit`); `wrapDelta(dx)` = `((dx + 0.5) % 1 + 1) % 1 - 0.5`.
- `roundCoordinate(value)` → `Number(value.toFixed(6))`; `validCoordinates(location)`
  accepts a GeoJSON Point with finite `coordinates[0]` in `[-180,180]` and
  `coordinates[1]` in `[-90,90]`.
- Shape types in normalised world coordinates:
  `MapShape = { type:"rectangle", minX, minY, maxX, maxY } | { type:"circle", x, y, radius } | { type:"polygon", points: WorldPoint[] }`;
  `MapDraft` is the in-progress pointer state; `draftToShape(draft)` returns a
  completed shape (rectangle bounds from start/current, circle radius `Math.hypot`,
  polygon points copy).
- `shapeContains(shape, point)`: rectangle inclusive (`>= min && <= max`); circle
  `Math.hypot(point.x - shape.x, point.y - shape.y) <= shape.radius`; polygon
  even-odd ray cast with the prototype's `|| Number.EPSILON` vertical-edge guard.
- `shapeToGeoJsonPolygon(shape)` → `{ type:"Polygon", coordinates:[[[lng,lat], …]] }`
  with a closed ring: rectangle four corners, polygon clicked points plus closing
  point (fewer than 3 points raises/returns null and the UI refuses), circle
  `CIRCLE_SEGMENTS` samples on the projected circle converted with `unproject`.
  Circle membership is therefore exact in the client predicate and approximated by the
  sampled polygon in the server filter; 32 segments keep the boundary difference
  negligible. Documented limitation, not hidden.
- `groupMarkers(points, zoom)` → cluster groups. Convert each point's world position
  to pixels at `zoom` (`scale = TILE_SIZE * 2 ** zoom`, relative to the first point
  with `wrapDelta`), greedily join the first group where every member is within
  `CLUSTER_DISTANCE` px (all-member condition), else start a group; group position is
  the pixel mean. `canZoomSeparate(group, zoom)` computes
  `nextZoom = Math.min(MAX_ZOOM, zoom + CLUSTER_ZOOM_STEP)`, returns true only when
  `nextZoom > zoom` and every pair in the group is more than `CLUSTER_DISTANCE` px
  apart at `nextZoom` (the +1.5 rule); otherwise the UI opens the list dialog.
- `pinTone(point)` → `"unapproved" | "damage" | "crash" | "defect"` and `pinColor`.
- `boundsForPoints(points)` for the fit-to-route control (fallback to
  `FALLBACK_CENTER` at zoom 5 when empty).

**`front/src/utils/review-map-layers.ts`** — layer menu/settings rules:

- `MapLayerId = "osm" | "mapir" | "google"`; `REVIEW_MAP_LAYERS` with labels
  «OpenStreetMap (OSM)», «map.ir», «Google Earth · ماهواره‌ای» and attribution strings
  matching OSM/map.ir.
- `GOOGLE_SATELLITE_DEPLOYMENT = { authorized: false }` (deployment in Iran); Google's
  option is always disabled with «نیازمند دسترسی», selecting it shows
  «نمای ماهواره‌ای گوگل · نیازمند مجوز استقرار و کلید API».
- `layerAvailability(layer, keys)`: OSM always; map.ir only with a non-empty session
  key (reason «لایه map.ir به کلید دسترسی نیاز دارد.»); Google only if authorized and
  keyed. `tileUrl(layer, keys)` returns the OSM URL or
  `https://map.ir/shiveh/xyz/1.0.0/Shiveh:Shiveh@EPSG:3857@png/{z}/{x}/{y}.png?x-api-key=<key>`;
  no URL for Google.
- Session key store: module-level in-memory object (not localStorage, not cookies),
  `setMapKeys({ mapir, google })`; reload clears it. Settings dialog copy:
  title «تنظیمات سرویس‌های نقشه»; note «کلیدها در همین نشست استفاده می‌شوند. OSM برای
  نقشه آنلاین کلید نمی‌خواهد.»; fields «کلید وب map.ir» (password, LTR, maxlength
  2048), «کلید Google Maps JavaScript API» (disabled, warning «نمای ماهواره‌ای گوگل
  برای استقرار این پروژه در ایران در دسترس نیست…»), links «مستندات map.ir»,
  «شرایط Google Maps», «محدودیت‌های جغرافیایی Google»; submit «اعمال کلیدها»; toast
  «تنظیمات نقشه اعمال شد.»; re-select the active layer after apply when it is not
  OSM.
- Layer status messages: loading «در حال دریافت نقشه …», ready «OSM فعال است» /
  «OSM فعال است · بخشی از کاشی‌ها هنوز دریافت نشده‌اند» (map.ir equivalent), error
  «دریافت کاشی‌های … موفق نبود.» with a «تلاش دوباره» button that remounts the tile
  layer; each layer keeps its own state so a map.ir failure does not mark OSM failed.

**`front/src/utils/review-queue.ts`** — extends the Phase 1 filter model:

- `ReviewCenterMode = "queue" | "archive" | "map"`. Scope defaults:
  `queue` = `REVIEW_QUEUE_STATUSES`; `archive` = `REVIEW_ARCHIVE_STATUSES`;
  `map` = `["approved","completed"]` with `groupKeys: ["accident"]` fixed (approved /
  completed accidents, matching the prototype's `scope()` for `map`).
- `ReviewCenterFilters` adds `number`, `accidentTypes`, `collisionTypes`,
  `officerIds`, `travelDirection` (`undefined` = all, else `"WEST" | "EAST"`),
  `sendFrom`, `sendTo`, `eventPreset`, `sendPreset`, `page`. `dateFrom` / `dateTo`
  keep the existing URL keys and mean occurrence dates; values are Jalali
  `YYYY/MM/DD` text (Persian digits accepted on parse, stored canonical Latin).
  Presets are `undefined` (all) or `"7" | "30" | "365"`; labels «همه تاریخ‌ها», «یک
  هفته اخیر», «یک ماه اخیر», «یک سال اخیر». Geometry is **not** in the URL — shapes
  are temporary per ch. 8 and live in component state.
- `parseReviewCenterSearch` / `toReviewCenterQuery` handle the new query keys
  (`number`, `severity`, `collision`, `officer`, `direction`, `sendFrom`, `sendTo`,
  `eventPreset`, `sendPreset`); unknown/invalid values are dropped as before. Mode
  `map` rejects `status` and `type` query values (scope is fixed).
- Date helpers (pure, exported for tests): `parseJalaliInput(text)` → civil
  Gregorian `{ year, month, day }` or `null` using `date-fns-jalali`/the Persian
  calendar; `formatJalaliInput(date)`; `toRequestDate(value)` → `YYYY-MM-DD`;
  `effectiveDateBound(manualFrom, manualTo, preset, now)` mirrors the prototype:
  invalid manual text is ignored for filtering, preset lower bound is local
  `today - (preset - 1)` days, effective `from = max(manualFrom, presetFrom)` (preset
  has no upper bound), effective `to = manualTo`; an inverted range is sent as-is so
  the backend's `$gte/$lte` naturally matches nothing. `validateReviewDateFilters`
  returns field labels and warnings: «زمان وقوع از نامعتبر است.» / «… تا …» /
  «ارسال از …» (`${label} نامعتبر است.`), and «تاریخ «از» باید پیش از تاریخ «تا»
  باشد.» for inverted manual pairs on either date group (not for preset-derived
  inversions).
- `toOversightFilters(filters, mode, organizationId, geometry?)` returns
  `OversightListFilters`: `includeMap: true`, `sort: "queue"`, `limit: 10`, the mode's
  `reviewStatus` (or selected single status), `scopeReviewStatus`,
  `scopeGroupKeys` (only for `map`: `["accident"]`; queue/archive omit it),
  `groupKeys` (mode `map` fixed to `["accident"]`; queue/archive from the type
  filter), `number`, `accidentTypes`, `collisionTypes`, `officerIds`,
  `travelDirection`, resolved occurrence `dateFrom`/`dateTo`, `sendFrom`/`sendTo`,
  `geometry` from `shapeToGeoJsonPolygon(shape)` when a shape is active. Presets and
  manual dates are already resolved/intersected in the helpers.

**`front/src/utils/review-edit.ts`** — location scope helpers:

- `LOCATION_SCOPE_KEYS` = `["location", "travel_direction", "laneId"]` (reports have
  no `laneId`).
- `locationScopePatch(source, baseline, draft)` filters `buildReviewPatch` to those
  keys; `locationScopeDirty`; `restoreLocationScope(source, baseline, draft)` returns
  a draft with only those keys reset to baseline (other unsaved edits stay);
  `directionChoices(current)` returns the canonical options «اهواز به بندر امام»
  (`WEST`) / «بندر امام به اهواز» (`EAST`) plus the current non-canonical value when
  one exists so opening a case never silently clears it. `validateLocationDraft`
  reuses `validateLocationPair` and checks `location` is a valid Point after rounding.

### Components

- **`front/src/components/patrol/map/ReviewMap.tsx` / `ReviewMapClient.tsx`** —
  dynamic (`ssr:false`) wrapper around `MapContainer`, same pattern as
  `ReportLocationMap.tsx`. Height lives on a wrapper div; `MapContainer` is
  `h-full w-full` (map-surface rule). Props: `points`, `selectedId`, `onSelect`,
  `onOpen`, `shape`, `onShapeChange`, `fitKey`, `centerPoint`, `drawingEnabled`,
  `picker` (single-point case mode), `layer`, `onLayerChange`, `interactive`.
  - `TileLayer` built from `tileUrl(layer, keys)`, tile size 256, min/max zoom 5/19,
    keyed by `layer + retryToken`; tile events drive per-layer status and the retry
    button. Attribution from the layer config.
  - Markers/clusters are react-leaflet `Marker`s with custom `divIcon` content
    computed from `groupMarkers(points, zoom)` (recomputed on `zoomend`/`moveend`, on
    points change and after resize). Cluster button: number, aria-label «N گزارش نزدیک
    به هم؛ برای بزرگ‌نمایی یا انتخاب کلیک کنید»; click zooms to centroid via
    `canZoomSeparate` when true, else opens the list dialog. Single marker: `divIcon`
    with the tone colour and type icon, aria-label `number · type`; click selects,
    double-click opens. Each marker gets an `open` button/enter action when selected.
  - Draw controls: menu «ترسیم چندضلعی», «ترسیم مستطیل», «ترسیم دایره», «ویرایش
    محدوده» (enabled only with a shape; clears current shape and starts the same draw
    mode), clear «حذف محدوده ترسیم‌شده». While drawing, map dragging is disabled;
    pointer events convert `latlng` through `project` to world coords and feed the
    pure draft reducer. Polygon: click adds vertices, double-click finishes; rectangle
    and circle: pointer down/move/up. Finishing sets the shape, resets page to 1,
    closes menus, isolates the selection if it left the filtered set and toasts
    «فیلتر مکانی اعمال شد.»; fewer than 3 polygon points toasts «برای انتخاب محدوده
    چندضلعی حداقل سه نقطه مشخص کنید.»; clear toasts «محدوده انتخابی حذف شد.» and
    resets page 1. Escape cancels draw/menu. Selection overlay is drawn from the shape
    converted to lat/lng polygon (draft preview uses the same conversion).
  - Controls: zoom in/out (±1, clamped 5–19), «نمایش موقعیت انتخاب‌شده» (focus point
    at zoom ≥10.5), «نمای کامل مسیر» (fit all current points, fallback Iran centre),
    layer menu button, draw menu button, clear button. Keyboard on the map surface:
    arrows pan by 55 px, `+`/`=`/`-` zoom, `Home` fits the route, Escape closes.
  - Layer menu: radio items with disabled option and «نیازمند دسترسی», plus
    «تنظیم دسترسی نقشه» opening the settings dialog.
- **`front/src/components/patrol/map/ReviewMapPanel.tsx`** — the panel used inside
  queue/archive and as the whole «نقشه تصادفات» page: header «نقشه گزارش‌ها» with «N
  موقعیت» (`map.points.length`), layer status/retry, map, legend, counters. Legend:
  queue → «تأییدنشده» only; archive → all present tones («تأییدنشده، تصادف با آسیب،
  تصادف بدون آسیب، خرابی تجهیزات»); map view → «تصادف با آسیب» + «تصادف بدون آسیب».
  Counters: «کل گزارش‌ها» = `map.scopeTotal`; «منطبق با فیلترها» = `total`;
  «در محدوده انتخابی» = `shape ? map.points.length : "—"`. Geometry active → points
  without coordinates are already absent from `map.points`, so the located count
  equals the area count. Dialogs (portal, `useScrollLock`, Escape closes,
  `z-[100000]`): «گزارش‌های این محدوده» / «گزارش‌های این موقعیت» listing number + type
  with pin icon; choosing a row selects and opens the case.
- **`ReviewQueueFilters.tsx`** (extended) — status cards stay for queue/archive and
  are hidden in map mode; «شماره گزارش» text input (placeholder «شماره گزارش را وارد
  کنید»); multi-value checkbox menus with «همه» for نوع گزارش (queue/archive only;
  in map mode the kind is fixed to accident), نوع تصادف (فوتی/جرحی/خسارتی), نوع
  برخورد (from `collision_type.gets`), مأمور گشت (from `getPatrolOfficers`, existing
  action), plus single-select جهت آزادراه («همه جهت‌ها», «اهواز به بندر امام», «بندر
  امام به اهواز»); collapsible «بازه‌های زمانی» section with two fieldsets «تاریخ
  وقوع» and «تاریخ ارسال», each «از تاریخ» / «تا تاریخ» Jalali text inputs
  (`placeholder="۱۴۰۵/۰۸/۲۸"`, `dir="ltr"`) and preset select; validation warning
  rendered in `#date-filter-warning` (`role="status"`). Reset «پاک‌کردن فیلترها»
  clears every filter, presets and the active shape; focus returns to the number
  input. Option-load failures show a small note and keep selected values.
  Existing `FilterPill`/`MyInput`/`DarkModal` primitives are reused; the Jalali date
  field is a small client component (`PatrolDateField`) using the already-installed
  `react-multi-date-picker` with `persian`/`persian_fa`, emitting `YYYY/MM/DD`.
- **`ReviewCenterView.tsx`** — supports mode `map`: fetch with `includeMap`, render
  filters + `ReviewMapPanel` only (no table, no status cards, no type filter). Queue
  and archive render filters, then on large screens a two-column grid: table + map
  panel side by side (map sticky within the row), stacked below `lg`. Selection
  state (`selectedId`) lives here: row click/marker click sets it (marker click
  focuses the marker at ≥10.5 zoom; row click scrolls the selected row into view),
  double-click or the existing «مشاهده» link opens the case via
  `reportDetailHref(patrolManagerRoutes.root(), id, source)`; waiting reports keep
  Phase 1's auto-start-on-open. Selection resets when it disappears from the filtered
  rows or when filters/page change.
- **`ReviewQueueTable.tsx`** — takes `selectedId`, `onSelect`, `onOpen`; rows are
  focusable (`tabIndex=0`, `aria-selected`), click selects, double-click opens;
  headers/columns/links unchanged.
- **Route/nav** — add `/patrol-manager/map` (`front/src/app/patrol-manager/map/page.tsx`)
  rendering the map-mode view, nav entry «نقشه تصادفات» (icon `map`) in the بررسی
  section of `PATROL_MANAGER_NAV`, and `patrolManagerRoutes.map()`. Update
  `panel-routing-test.py` expectations.
- **Service/action types** — `report-sources.ts` adds `OversightMapPoint`,
  `OversightMapResult`; `OversightListResult.map?`; `OversightListFilters extends
  OversightFilters` carrying `includeMap`, `scopeReviewStatus`, `scopeGroupKeys`.
  `OversightFilters` adds the new row filters (`number`, `accidentTypes`,
  `collisionTypes`, `travelDirection`, `sendFrom`, `sendTo`, `geometry`) and
  `OversightRow` adds `collision_type`, `travel_direction`. `fetchOversightList`
  forwards the new keys. `fetchOversightStats` keeps accepting
  `Omit<OversightFilters,"page"|"limit">` (new row filters become available there
  automatically; list-only scope keys are not part of that type).

### Case location workflow (FR-007)

`ReviewCaseEditor` extends `ReviewEditorController` with:

- `saveLocation()`: validates the location scope (`validateLocationDraft`), builds
  `locationScopePatch(source, baseline, draft)`, refuses empty with «تغییری برای ذخیره
  وجود ندارد.», sends the same `reviewUpdate` act with `expectedUpdatedAt` and only
  that subset (single-flight with the global save), on success toasts «موقعیت جدید
  ذخیره شد.» and refreshes; server errors surface through `getPatrolErrorMessage`.
- `cancelLocation()`: restores location-scope keys from baseline via
  `restoreLocationScope`, closes the location editing mode, resets map view, toasts
  «تغییرات ذخیره‌نشده موقعیت لغو شد.» — other unsaved edits are kept.
- `locationDirty`, `locationEditing`, `setLocationEditing`.

`ReportDetail`'s rail location card becomes `ReviewLocationCard` when an editor is
present (org/read-only surfaces keep `ExpandableReportMap`):

- Read-only: existing computed map/preview and values, plus a disabled/non-editable
  notice; buttons hidden.
- Editor (`canEditFields` = status `under_review`, else locked): «اصلاح موقعیت مکانی»
  button enters `locationEditing`, focuses the map and toasts «برای اصلاح موقعیت،
  روی نقطه موردنظر نقشه کلیک کنید و سپس ذخیره موقعیت را بزنید.» (locked status →
  «اصلاح موقعیت مکانی در وضعیت فعلی پرونده مجاز نیست.»). The map is a single-point
  `ReviewMap` (same layer menu/settings/status/retry and zoom controls) with click
  picking enabled while editing: each click sets the draft `location` to a GeoJSON
  Point with `roundCoordinate` applied to lat and lng, updates the LTR coordinate
  inputs, and centers the marker. Controls: «بزرگ‌نمایی», «کوچک‌نمایی», «نمایش موقعیت
  گزارش» (reset view to the draft location at zoom 14.5, or fallback if unset), and
  coordinates inputs. «جهت حرکت» select uses `directionChoices` (maps to
  `travel_direction`); accidents additionally show «خط / باند» select from the
  existing `position` lookup (maps to `laneId`). «ذخیره موقعیت» and «لغو جابه‌جایی»
  call `saveLocation` / `cancelLocation`; they are hidden/disabled when not editable
  or when not editing.
- `BasicFieldsEditor` drops its duplicate location pair / direction / lane controls
  (moved to the location card); its other fields stay. Existing `location`
  `[999,999]` sentinel handling and validation errors remain in `review-edit.ts`.

## Spec coverage and limitations

| Item | Phase 3 outcome |
| --- | --- |
| FR-005 map & selection | Projected-space geometry (rectangle/circle/polygon), 31 px all-member clusters, +1.5 zoom separation, row/point sync, open, keyboard, counters; server `$geoWithin` keeps table/counters/stats consistent |
| FR-006 map services | OSM default; map.ir with session key; Google satellite disabled for Iran deployment with reason; per-layer status/error/retry; settings dialog; keys in memory only |
| FR-007 location correction | Map pick with 6-decimal rounding; direction/lane; separate save/cancel scope; read-only gating; existing `reviewUpdate` act and conflict guard |
| Circle filter | Exact in client geometry predicates; approximated as a 32-vertex polygon in the server `geometry` filter |
| Archive rejected scope | Unavailable: the model has no review `rejected` status; sync-rejected rows stay in the table and are excluded from map points |
| Location audit «اصلاح موقعیت» | Unavailable: `review_history.action` enum has review transitions only; no model change |
| Map service keys | In-memory session store only; not persisted across reloads |
| Large point sets | Unfiltered archives can return many points; projection is minimal and callers can narrow with dates/type. No silent cap is added |

## Verification

- Backend (`back/test/oversight-list-test.ts`, same DB script, one file at a time):
  geometry rectangle and polygon filter both collections and exclude unlocated docs,
  geometry included in stats/statusCounts parity, invalid polygon rejected with the
  Persian message; direction matches «اهواز - بندر امام» and QA dynamic answer
  «اهواز به بندر امام» but not «بندر امام به اهواز»; severity normalises «فوتی در
  صحنه» ↔ «فوتی» and closes incident-report rows; collision accident-only; report
  number tokens match Persian/Arabic digits, `ي/ك`, ZWNJ and whitespace; send dates
  filter `reported_at` independently of occurrence dates and coexist as AND;
  `includeMap: true` returns `map.scopeTotal` ignoring user filters (but respecting
  scope) and `map.points` excluding sync-rejected/unlocated rows, respecting filters
  and geometry; `includeMap` omitted leaves the result without `map`;
  `getOversightStats` honours the new filters.
- Frontend pure tests:
  - extend `.workbuddy-ai/tools/review-center-test.py` / `review-center.test.mjs` for
    new filter parsing/query serialization, mode scopes, Jalali parsing/rounding,
    preset intersection, invalid/inverted warnings, `toOversightFilters` including
    geometry/scope fields;
  - new `.workbuddy-ai/tools/review-map-geo-test.py` / `review-map-geo.test.mjs`
    compiling `review-map-geo.ts` and `review-map-layers.ts` and asserting: Mercator
    clamp/wrap, rectangle inclusive bounds, circle Euclidean predicate, polygon ray
    cast parity (crossing parity), closed GeoJSON rings, 31 px all-member grouping,
    +1.5 next-zoom separation, pin tones/colours, layer availability/session key,
    tile URL without/with key; update `review-edit-test.py` for
    `locationScopePatch`/restore/direction choices/rounding; update `map-surface-test.py`
    for the new `MapContainer` wrapper; update `panel-routing-test.py` for the map nav
    entry.
- Gates: `deno check mod.ts`; backend tests `oversight-list-test`,
  `oversight-review-bulk-test`, `review-edit-test`, `review-edit-policy-test`;
  `python3 .workbuddy-ai/tools/{review-center-test,review-map-geo-test,review-edit-test,audit-frontend-actions,panel-routing-test,map-surface-test,theme-audit}.py`;
  `cd front && ./node_modules/.bin/tsc --noEmit -p tsconfig.json && ./node_modules/.bin/next lint`
  (existing three warnings only); regenerate and copy `selectInp.ts`; `git diff
  --exit-code -- back/models` empty; `cmp -s back/declarations/selectInp.ts
  front/src/types/declarations/selectInp.ts`.
