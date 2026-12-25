# Patrol Review Analysis — Design

Date: 2026-12-24
Status: approved
Scope: Phase 4 of the patrol review center — the «تحلیل‌ها» screen (FR-021,
FR-027–FR-034; US-001, US-021, US-027–US-034).

## Context

Phases 1–3 delivered the queue, archive, case editing and the review map. The
roadmap (`docs/superpowers/plans/2026-12-23-patrol-review-center-queue-case.md`)
assigns Phase 4 the eight analyses described in SPEC ch. 18:

- دید کلی — `holiday` (monthly holiday split), `hour` (7×24 hour/day matrix),
  `collision` (approved collision list), `severity` (three severity shares).
- مقایسه زمانی — `count`, `fatal`, `night`, `impact` over Jalali months or years.

The project constraint stands: **`back/models/*` is not changed**. Every
mapping below reads existing fields.

## Approaches considered

1. **One read-only backend analysis act (chosen, approved by the user).**
   `incident_report.getOversightAnalysis` sits beside `getOversightList` in
   `back/src/incident_report/oversight/`, under the same `incident_patrol` gate
   and `resolveOversightScope` scope. It takes the shared analysis filters plus
   the selected chart, period and impact choice, runs one grouped aggregation
   over the `accident` collection for the approved/completed accident population,
   and returns the finished model: KPIs, chart series and the table headers/rows
   that the CSV export reuses verbatim.
2. Computing in the browser from `getOversightList` pages. Rejected: the list is
   paginated (10 rows a page) and capped, while the population is ~92k documents
   and the KPIs/tables must agree with the full filtered set.
3. Reusing `accident/charts/*` acts. Rejected: they use `accidentOnlyFilter`
   (not the oversight scope or approved/completed review states), have a
   different filter surface (no review status, no scope, no manual holiday list)
   and different output shapes; adapting them would leave two definitions of the
   analysis population drifting apart.

## Goals

- Eight analysis tabs with axis tabs (دید کلی / مقایسه زمانی), chart tabs,
  filter panel, applied-filter chip summary and a table for every chart.
- One shared filter model applied with AND to every analysis:
  occurrence-from/to, number, report type, review status, severity, collision,
  officer, travel direction, lighting, weather, vehicle type, cargo, plus
  send-from/to. Filters are single-select (or text/date) with «همه» default.
- Period generation for the temporal analyses: month/year buckets in Jalali
  between the applied occurrence bounds (falling back to the base population's
  min/max date), 5000-group cap, empty periods included as zero.
- Holiday calendar = Friday plus the manual Jalali list (validated, deduped on
  apply, separated by newline, comma, «،» or «؛»).
- CSV export `Nejat_Analysis_<key>.csv` from the same model headers/rows, with
  UTF-8 BOM, CRLF, doubled quotes and formula-prefix neutralisation.
- «بارگذاری مجدد» refetches the same request and shows a success message.
- «نقشه‌ها» disabled in the analysis screen; `/patrol-manager/map` and the
  public map route are untouched. Sidebar and workspace bar are hidden by CSS
  while on the analysis route.
- Analysis state lives in session memory: switching charts or axes keeps the
  applied filters, period, impact and holiday list; hiding/re-showing the filter
  panel keeps the applied filters (un-applied input edits are discarded and
  rebuilt from the applied state).

## Non-goals

- No `back/models/*` change, no nested collections, no new dependency.
- No official holiday calendar feed, no spatial analysis inside this panel, no
  independent vehicle/equipment/weather/cargo charts (they are filters only), no
  click-a-bar filtering, no analysis of non-accident reports.
- No change to the public `/charts/*` dashboard pages or the review map.

## Mapping spec concepts onto stored data

| Spec concept | Stored field | Notes |
| --- | --- | --- |
| Population (`anBase`) | `accident` docs in oversight scope, `review_status` in `approved`/`completed`, valid `date_of_accident` | Same scope as the archive; no synthetic samples |
| `type` (تصادف با/بدون آسیب به تجهیزات راه) | `facility_damage_dtos` non-empty (`damage`) vs empty/absent (`crash`) | Matches the map pin tone mapping; no accident currently has facility damage |
| `status` | `review_status` (`approved` / `completed`) | Base already restricts to these two |
| `severity` | `type.name` | Stored `خسارتی`, `جرحی`, `فوتی`; categories are `خسارتی`, `جرحی`, `فوتی در صحنه` (stored `فوتی` → «فوتی در صحنه»); anything else → off-list row |
| `collision` | `collision_type.name` | 20 approved options + «ثبت نشده / خارج از فهرست». Legacy spellings are normalised to the canonical option (see alias list below); never exact-match raw text |
| `officer` | `officer._id` | Options come from `getPatrolOfficers`, sent as `officerIds: [id]` |
| `direction` | `travel_direction`, fallback `dynamic_answers` direction | Reuse the existing WEST/EAST pattern from the oversight pipeline |
| `lighting` | `light_status.name` | Options `روز`, `طلوع`, `غروب`, `شب با روشنایی`, `شب بدون روشنایی`; stored `شب با نور کافی` → «شب با روشنایی», `شب با نور ناکافی` → «شب بدون روشنایی»; `نامشخص` is off-list (not selectable, still counted in totals) |
| `weather` | `air_statuses.name` | Options from SPEC: `صاف`, `ابری`, `بارانی`, `برفی`, `مه‌آلود`, `غبارآلود`, `باد شدید`, `طوفان شن`; normalise stored spelling (`مه الود`→`مه‌آلود`, `غبار الود`→`غبارآلود`); `تگرگ`, `طوفانی`, `نامشخص` are not selectable but stay in totals |
| `vehicle` | `vehicle_dtos.vehicle_type.name`, fallback `dynamic_answers` question `…vehicleType` | Options from SPEC + `موتورسیکلت`: `سواری`, `وانت بار`, `موتورسیکلت`, `مینی‌بوس`, `اتوبوس`, `کامیونت`, `کامیون`, `تریلی`, `تانکر حمل مواد خطرناک`, `خودروی آتش‌نشانی`, `سایر`; aliases `وانت`→`وانت بار`, `کشنده`→`تریلی`; legacy rows have nil `vehicle_type`, so this filter narrows only rows that carry a type |
| `cargo` | `dynamic_answers` question ending in `cargo` (the model has no typed cargo field) | Options `بدون بار`, `مواد سوختی`, `محصولات کشاورزی`, `مصالح ساختمانی`, `مواد خطرناک`, `سایر`; requires a cargo-eligible vehicle (`وانت بار`, `کامیونت`, `کامیون`, `تریلی`, `تانکر حمل مواد خطرناک` or their stored aliases). Two conditions evaluated independently, per SPEC ch. 19 |
| `number` | `report_id`, fallback `serial` | Same normalisation/token matching as the oversight list (Persian/Arabic digits, `ي/ك`, ZWNJ) |
| Occurrence dates | `date_of_accident` | Local Tehran day bounds inclusive, via `moment(...).startOf/endOf("day")` as in the oversight pipeline |
| Send dates | `reported_at` | Local Tehran day bounds inclusive |
| `holidays` | request list of Greenwich civil dates (`YYYY-MM-DD`) | Client parses Jalali text with the existing Intl-free arithmetic and sends ISO dates; server dedupes |

### Severity categories

`خسارتی`, `جرحی`, `فوتی در صحنه` — stored `type.name` of `فوتی` maps to the
third; anything else (absent or unknown) becomes «ثبت نشده / خارج از فهرست» in
the severity analysis. «شدید» = `جرحی` + `فوتی در صحنه`.

### Collision aliases

Canonical list (20, SPEC order): the list in `Nejat_V52.html`
`COLLISION_OPTIONS`. Stored variants map to it by whitespace/ZWNJ-insensitive
normalisation plus these aliases:

- `برخورد با وسیله پارک شده` → `برخورد با وسیله پارک‌شده`
- `برخورد وسیله نقلیه با شی ثابت` → `برخورد وسیله نقلیه با شیء ثابت`
- `چند برخوردی` → `چندبرخوردی`
- `بر خورد موتورسیکلت با عابر` → `برخورد موتورسیکلت با عابر`
- `برخورد وسیله نقلیه با وسیله نقلیه پارک شده` → `برخورد با وسیله پارک‌شده`
- `برخورد با سوارکار /سوارکاران` → `برخورد با سوارکار / سوارکاران`

Anything else (including null/empty) is counted in «ثبت نشده / خارج از فهرست»
row/chart bucket and in no canonical option.

## Backend design

### Act and files

- `back/src/incident_report/oversight/analysis/{analysisConstants.ts, analysisFilters.ts, analysisPipeline.ts, analysisModel.ts}` — pure modules (constants, alias maps, filter preparation, pipeline builders, model/period builders).
- `back/src/incident_report/oversight/getOversightAnalysis/{mod.ts, getOversightAnalysis.val.ts, getOversightAnalysis.fn.ts}`.
- Register in `oversightSetup()` (`back/src/incident_report/oversight/mod.ts`).
- Regenerate `back/declarations/selectInp.ts` and copy to
  `front/src/types/declarations/selectInp.ts` after the act schema is added, then
  verify `audit-frontend-actions.py`.

### Request (`set`)

```ts
{
  organizationId?: string,
  analysis: "holiday" | "hour" | "collision" | "severity"
    | "count" | "fatal" | "night" | "impact",
  period?: "month" | "year",          // default "month"
  impact?: string,                    // default "all" or a canonical collision option
  dateFrom?: string, dateTo?: string, // occurrence bounds, Gregorian ISO dates
  sendFrom?: string, sendTo?: string, // send bounds, Gregorian ISO dates
  number?: string,
  type?: "damage" | "crash",
  status?: "approved" | "completed",
  severity?: string,                  // canonical severity label
  collision?: string,                 // canonical collision option
  officerIds?: string[],              // 0 or 1 id; empty = all
  travelDirection?: "WEST" | "EAST",
  lighting?: string,                  // canonical lighting label
  weather?: string,                   // canonical weather label
  vehicle?: string,                   // canonical vehicle type label
  cargo?: string,                     // canonical cargo label
  holidays?: string[],                // Gregorian ISO dates (YYYY-MM-DD)
}
```

Strict superstruct validator built from existing deps (`array`, `enums`,
`number`, `object`, `optional`, `string`, `objectIdValidation`); unknown keys
rejected as on the sibling acts. `get: object({})` — the act builds its own
projections.

### Server flow

1. `resolveOversightScope(user, organizationId)` — identical to list/stats. A
   user without authority gets the existing Persian authorization error.
2. `prepareAnalysisFilters(set)` in `analysisFilters.ts` validates dates (ISO
   `YYYY-MM-DD`), trims/normalises single-select values, dedupes holiday dates
   and rejects invalid ones with «حداقل یک تاریخ در فهرست تعطیلات نامعتبر است.».
   Filter aliases are resolved here to raw stored-name arrays (`$in` lists).
3. Base population match (`baseMatch(scope)`): scope AND
   `review_status ∈ [approved, completed]` AND `date_of_accident: {$type: "date"}`
   (parseable; `null`/missing excluded). This mirrors `anBase`.
4. Filter match (`analysisMatch(filters, base)`):
   - `dateFrom/dateTo` → `date_of_accident` local-day range;
   - `sendFrom/sendTo` → `reported_at` local-day range;
   - `number` → normalised token `$regexMatch` on `report_id`/`serial` (reuse
     `normalizeNumberTokens`/escape style from `filterValues.ts`);
   - `status` → `review_status`;
   - `type` → `$expr` over `$size({$ifNull:["$facility_damage_dtos",[]]})`;
   - `severity` → normalized `type.name` alias set;
   - `collision` → `collision_type.name` alias set (exact raw names generated
     from canonical mapping; unknown never matches a canonical filter);
   - `officerIds` non-empty → `officer._id: {$in: ids}`;
   - `travelDirection` → existing WEST/EAST OR-expression (typed field or
     `dynamic_answers` direction answer);
   - `lighting` → `light_status.name` alias set;
   - `weather` → `air_statuses.name` alias set;
   - `vehicle` → `$or` of `vehicle_dtos.vehicle_type.name` alias set and
     `dynamic_answers` elemMatch question_key `/(^|\.)vehicleType$/` value alias
     set;
   - `cargo` → elemMatch question_key `/(^|\.)cargo$/` value in option's alias
     set AND (separately) a cargo-eligible vehicle type (typed or dynamic).
5. Period bounds (`analysisPeriods`): when `analysis` is temporal
   (`count`/`fatal`/`night`/`impact`), start = `filters.dateFrom` else the base
   population's minimum local date; end = `filters.dateTo` else base maximum
   local date. Base min/max come from one small aggregation over `baseMatch`
   with `$group` min/max `date_of_accident`, converted to Tehran civil dates via
   `$dateToString` (timezone `Asia/Tehran`). Missing/unordered bounds →
   `periods = []`. Otherwise generate months or years from start to end in
   Jalali, capped at 5000 entries; each period carries its `[startIso, endIso]`
   local-day bounds. When `filters.dateFrom/dateTo` are absent and other filters
   narrow the rows, empty periods still appear because bounds come from the base
   population.
6. Grouped aggregation over `accident` (raw collection driver, like the list):
   one `$match` combining steps 3–4, then one `$group` sized to the analysis,
   all date derivation done in MongoDB with `timezone: "Asia/Tehran"`:
   - `holiday`: group by Tehran local date string (`$dateToString`
     `"%Y-%m-%d"`) → JS classifies each date into Jalali month and
     holiday/non-holiday (Friday from `$dayOfWeek` with Tehran timezone or JS
     weekday of the date, plus the manual holiday set) and sums into 12 month
     buckets (same-named months of different years aggregated).
   - `hour`: group by `{dayOfWeek, hour}` (`$dayOfWeek`, `$hour` with Tehran
     timezone) → 7×24 matrix, Saturday-first. First maximum wins on ties.
   - `collision`: group by `collision_type.name` → JS canonicalises (20 options
     + off-list). All 20 options always present, zero when absent.
   - `severity`: group by `type.name` → JS severity categories (3 + off-list
     when present).
   - `count`: group by local date string → JS maps to Jalali month/year period.
   - `fatal`: group by `{localDate, severityCategory}` → JS sums per period:
     `جرحی`, `فوتی در صحنه`, `شدید`, share (null when severe = 0).
   - `night`: group by `{localDate, lightingCategory}` where lighting category is
     one of `lit-night`, `unlit-night`, `other` → JS per period: two night
     series, total night, total all, share.
   - `impact`: group by `{localDate, collisionCategory}` → JS per period total
     and per-option counts (all options or one selected). Stacked series include
     only options with count > 0, plus off-list if present; table rows include
     all 20 options in `all` mode (plus off-list only if present in the filtered
     data), as SPEC ch. 18 states.
7. `buildAnalysisModel` turns the groups into:
   ```ts
   {
     analysis: AnalysisKey,
     total: number,                    // filtered population n
     empty: boolean,                   // total === 0 (base for UI message)
     kpis: Array<{ label: string; value: string }>,
     table: { headers: string[]; rows: Array<Array<string | number>> },
     chart: AnalysisChart,             // discriminated union by kind
     periods: number,                  // temporal analyses
   }
   ```
   Numbers in KPIs/table cells are formatted with Persian digits and one-decimal
   percentages; a zero denominator formats as «—». `chart` shapes:
   - `grouped-bar` (`holiday`, `night`): `{ kind, categories, series: [{name, values}] }`
   - `bar` (`count`, `fatal`, `impact` single option): `{ kind, categories, series: [{name, values: (number|null)[]}] }` — `null` renders «—» for fatal shares with empty denominators
   - `stacked-bar` (`impact` all): `{ kind, categories, series: [{name, values}] }`
   - `heatmap` (`hour`): `{ kind, days, hours, matrix, hourTotals, dayTotals }`
   - `hbar` (`collision`, `severity`): `{ kind, items: [{label, count, share}] }`
   The frontend never recomputes counts; it only lays out this model and
   formats/derives bar widths from the returned values.

### Filter alias mapping lives on the server

The canonical labels are defined once per layer (backend in
`analysisConstants.ts`, frontend in `review-analysis.ts` for select labels),
and backend tests assert the canonical lists match SPEC (20 collisions, 3
severities, 5 lighting, 8 weather, 11 vehicle, 6 cargo). Alias tables are
backend-only; the client sends canonical labels.

## Frontend design

### Pure module `front/src/utils/review-analysis.ts`

Tested without React (same pattern as `review-queue.ts`):

- Constants: `ANALYSIS_KEYS`, `ANALYSIS_TABS` (axis → chart entries with
  labels), `ANALYSIS_CHART_LABELS`, `ANALYSIS_DESCRIPTIONS` (the SPEC/V52 copy),
  `ANALYSIS_MONTHS`, `ANALYSIS_DAYS`, `ANALYSIS_SEVERITY`,
  `ANALYSIS_LIGHT`, `ANALYSIS_WEATHER`, `ANALYSIS_VEHICLE_TYPES`,
  `ANALYSIS_CARGO_TYPES`, `ANALYSIS_COLLISIONS`, `ANALYSIS_CHOICES` (select
  metadata), `ANALYSIS_DEFAULTS` (filters closed state? filters object + axis
  `"overview"`, key `"holiday"`, period `"month"`, impact `"all"`, hidden
  `false`, holiday text `""`).
- `parseAnalysisHolidays(text)` → `{ dates: string[]; error: string | null }`
  using `parseJalaliInput`/`toRequestDate` (Jalali → Gregorian ISO), splitting
  on newline/`,`/`،`/`؛`, dedupe, rejecting any invalid entry.
- `validateAnalysisFilters(filters)` → `string | null`: validates occurrence and
  send dates, order, and the holiday list, with the SPEC messages:
  «تاریخ نامعتبر است؛ تاریخ شمسی را با قالب سال/ماه/روز وارد کنید.»,
  «تاریخ شروع نباید پس از تاریخ پایان باشد.»,
  «حداقل یک تاریخ در فهرست تعطیلات نامعتبر است.».
- `toAnalysisRequest(state, organizationId)` → camelCase `set` for the act;
  normalises dates to Gregorian ISO, converts holidays to ISO list, appends
  `period`, `impact`, `analysis`.
- `analysisFilterChips(filters)` → applied-filter chip strings for the summary.
- CSV helpers: `buildAnalysisCsv(model)` → `\uFEFF` + header + rows joined with
  CRLF, every cell quoted and formula-neutralised (`=`, `+`, `-`, `@`, tab, CR
  get a leading `'`), inner quotes doubled; `analysisCsvFilename(key)` →
  `Nejat_Analysis_<key>.csv`.
- `analysisMemory` singleton: `{ state, save(state) }` for session memory
  (in-memory module state; cleared on reload). Not persisted to storage.
- View helpers: default filter draft builder, `axisForChart(key)` to restore
  axis from a remembered chart.

### Server action and types

- `front/src/app/actions/incident_report/getOversightAnalysis.ts`:
  `fetchOversightAnalysis(request)` mirroring `getOversightList.ts` (typed
  `Act["set"]`, cookies token, `unwrapApiResponse`, `getPatrolErrorMessage` at
  callers).
- Types in `front/src/services/report-sources.ts`: `OversightAnalysisKey`,
  `OversightAnalysisPeriod`, `OversightAnalysisChart`, `OversightAnalysisModel`,
  request/set type.

### Route, navigation and chrome

- `patrolManagerRoutes.analysis: () => "/patrol-manager/analysis"`.
- `PATROL_MANAGER_NAV` section «بررسی» gains `{ label: "تحلیل‌ها", icon: "chart", href: "/patrol-manager/analysis" }`.
- `PanelIconName` gains `"chart"` with a bar-chart path in
  `panel-icons.tsx`.
- `PanelShell` hides the sidebar and header by CSS on the analysis route
  (adds a `hidden` class when `pathname` equals the analysis route; elements
  stay mounted). Content then spans the full width.
- `front/src/app/patrol-manager/analysis/page.tsx` renders
  `<ReviewAnalysisView />` inside `Suspense` with `PageSkeleton`.
- `panel-routing-test.py` keeps covering nav/routes; add a pure assertion for
  the analysis route/icon material, and add `review-analysis.ts` to
  `review-analysis-test.py` + list in `panel-routing-test.py` if needed.

### Components

`front/src/components/patrol/analysis/`:

- `ReviewAnalysisView.tsx` — client page: state from session memory (axis, chart,
  applied filters, period, impact, holidays, hidden flag), fetch via
  `fetchOversightAnalysis`, loading/error/retry, refresh button (refetch +
  `toast.success` success message), export button (build CSV + blob download),
  «نقشه‌ها» disabled button, breadcrumb, axis tabs (switching axis activates the
  first chart of that axis), chart tabs, layout aside + main heading
  (title/description/actions), filter-chip summary, KPI cards, empty notice,
  chart area, table. Changing chart/axis/period/impact/refresh re-fetches with
  the same applied filters; changing filters re-fetches with page reset.
- `AnalysisFilters.tsx` — filter panel with date fields (`PatrolDateField` if
  suitable, otherwise text inputs matching `ReviewQueueFilters` Jalali inputs —
  inspect and reuse the same input pattern), number, single-select selects for
  choices (built from `ANALYSIS_CHOICES`), officer select loaded via
  `getPatrolOfficers`, holidays textarea shown only for `holiday`, error alert
  (`role="alert"`), «اعمال فیلترها» and «پاک کردن فیلترها» buttons. Draft state
  is local to the panel; mounting again rebuilds it from applied filters.
- `AnalysisCharts.tsx` — renders the chart union: vertical grouped/stacked/bar
  charts, horizontal bars, and the 7×24 heatmap, using `usePalette()` colours
  (no hardcoded palette classes or hex), accessible `role="img"` labels,
  value labels, and legend; tables always accompany them.
- `AnalysisTable.tsx` — scrollable RTL table from `model.table`.

Theme: all chrome uses semantic tokens (`bg-surface`, `text-fg`, `border-line`,
`tint-*`, etc.); chart series colours come from `usePalette()` `chart-1…5` /
semantic tokens. `theme-audit.py` must not regress.

## Testing and verification

- Backend pure tests (in `back/test/oversight-analysis-test.ts`): constants
  parity with SPEC, alias mapping (severity/collision/lighting/weather/vehicle/
  cargo), filter preparation/date validation/holiday dedupe, period generation
  (month/year, bounds fallback, reversed bounds → empty, 5000 cap), model
  builders for all eight analyses with zero denominators and empty data, and
  pipeline shape assertions (scope/population/filter stages).
- Backend DB tests (same test file, fixtures in `nejat_review_analysis_test` or
  the existing oversight test DB pattern): insert approved/completed accidents
  with controlled dates, severities, collisions, lighting, types, numbers, and
  non-approved/other rows; call the act through the real server and assert each
  of the 8 models, filters (including aliases, holidays, number, dates), empty
  result, CSV-relevant table rows, and authorization rejection.
- Frontend pure tests (`.workbuddy-ai/tools/review-analysis-test.py` +
  `review-analysis.test.mjs`): constants/choices parity, holiday parsing and
  errors, filter validation messages, request mapping, filter chips, CSV
  (BOM, CRLF, quotes, formula neutralisation, filename), axis lookup, memory
  default state. Add `front/src/utils/review-analysis.ts` to
  `panel-routing-test.py` or the new test tool as appropriate.
- Gates: `deno check mod.ts`, deno tests (one file at a time), declarations
  copy/consistency, `tsc --noEmit`, `next lint`, `audit-frontend-actions.py`,
  `panel-routing-test.py`, `review-center-test.py`, `review-map-geo-test.py`,
  `review-edit-test.py`, `map-surface-test.py`, `theme-audit.py`,
  `git diff --exit-code -- back/models`.
