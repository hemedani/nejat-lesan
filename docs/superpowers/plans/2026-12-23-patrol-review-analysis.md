# Patrol Review Analysis (Phase 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the «تحلیل‌ها» screen to the patrol review center (FR-021, FR-027–FR-034): eight read-only analyses over the approved/completed accident population, shared filters, Jalali periods, holiday calendar, KPI/chart/table model built on the server, CSV export, session-memory state.

**Architecture:** One new read-only act `incident_report.getOversightAnalysis` beside `getOversightList` in `back/src/incident_report/oversight/`, under the same `incident_patrol` gate and `resolveOversightScope` scope. Pure backend modules (`analysis/*`) hold the canonical lists, alias mappings, filter preparation, aggregation pipeline and model/period builders; the act runs one grouped aggregation over the raw `accident` collection and returns the finished model. Frontend keeps all rules in a pure module (`front/src/utils/review-analysis.ts`) tested without React; components only lay out the returned model.

**Tech Stack:** Deno + Lesan + MongoDB aggregation (`$group`, `$dateToString`/`$hour`/`$dayOfWeek` with `timezone: "Asia/Tehran"`, `$expr`, `$regexMatch`), `jalali-moment` (already imported by the oversight pipeline), Next.js 15 client components, TypeScript, existing `Button`/`MyInput`/`PatrolDateField`/`getPatrolOfficers`/`usePalette`/`react-hot-toast`.

**Spec:** `docs/superpowers/specs/2026-12-23-patrol-review-analysis-design.md`; requirements from `qa_docs/patrol_dashboard/Nejat_Freeway_Patrol_Center/Nejat_Freeway_Patrol_Center_SPEC.md` ch. 18 (lines 650–690), ch. 19 (lines 700–711), ch. 2/25/28.

## Global Constraints

- Do **not** change any file under `back/models/`. No new collections, no new npm or Deno dependencies.
- Every user-facing string is Persian/RTL. Backend validation errors throw Persian `Error` messages; frontend errors go through `getPatrolErrorMessage` / `unwrapApiResponse`.
- Backend formatting follows `back/deno.json`: tabs, 80 columns, 4-space indent. Frontend uses 2 spaces.
- Never hand-build panel URLs in components; use `patrolManagerRoutes`.
- Do not commit unless the user explicitly asks. This plan has no commit steps.
- Regenerate `back/declarations/selectInp.ts` and copy it to `front/src/types/declarations/selectInp.ts` after the act schema is added.
- DB-sharing Deno tests run one file at a time.
- No browser-side recomputation of counts: the server model is the single source of truth for KPIs, chart values and table rows; the CSV export uses `model.table` verbatim.
- No hardcoded colours in new components: chart series/chrome come from `usePalette()` tokens (`chart-1`…`chart-8`, `surface*`, `line`, `fg*`, `on-brand`); `theme-audit.py` must not regress.
- Analysis state is session memory only (module-level state in `review-analysis.ts`; no localStorage/cookies/URL query).
- All date filtering is inclusive Tehran local days (`moment(...).startOf/endOf("day")`), matching the oversight pipeline.

## Review Focus

1. **Population drift:** the base population is scope AND `review_status ∈ [approved, completed]` AND `date_of_accident` is a date. `status` filter narrows inside that; a base match that forgets the review states would count queue rows in every KPI.
2. **Legacy spellings:** stored collision, lighting, weather, vehicle and severity names are free Persian text (spaces/ZWNJ/legacy spellings). Both the filter match and the grouping canonicalisation must use the one alias helper; otherwise a filter and the chart disagree or a row falls into the off-list bucket silently.
3. **`$expr` collisions:** number, `type` and the accident-only clauses all want `$expr`. Collect them in one array and combine once (`$and`), never assign twice to the same key.
4. **Period bounds:** when occurrence bounds are missing, periods span the base population min/max *before* other filters, so a narrowed chart still shows empty periods; reversed or missing bounds give `[]`.
5. **Zero denominators:** share columns and fatal chart values must format «—» / `null` when the denominator is zero, not `NaN` or `0`.
6. **Tehran timezone:** every date/hour/day derivation uses `timezone: "Asia/Tehran"`; JS holiday weekday calculation must use the civil date independent of the server's local TZ.
7. **Tenant scope:** the act must call `resolveOversightScope` before any aggregation; a Manager narrowing `organizationId` still sees the legacy road clause; non-authorized levels get the existing Persian error.
8. **CSV protocol:** BOM, CRLF, every cell quoted, inner quotes doubled, formula prefixes neutralised — the same protocol as `report-sources` exports; the filename is `Nejat_Analysis_<key>.csv`.

---

### Task 1: Backend analysis constants and canonical/alias mappings (pure)

**Files:**
- Create: `back/src/incident_report/oversight/analysis/analysisConstants.ts`
- Create: `back/test/oversight-analysis-test.ts` (pure section at the top)

**Interfaces:**
- Consumes: nothing (no imports except types if any).
- Produces:
  - `type AnalysisKey = "holiday" | "hour" | "collision" | "severity" | "count" | "fatal" | "night" | "impact"`
  - `const ANALYSIS_KEYS = ["holiday","hour","collision","severity","count","fatal","night","impact"] as const`
  - `const TEMPORAL_ANALYSES = ["count","fatal","night","impact"] as const`
  - `const ANALYSIS_PERIODS = ["month","year"] as const`
  - `const ANALYSIS_OFF_LIST = "ثبت نشده / خارج از فهرست"`
  - `const ANALYSIS_COLLISIONS: readonly string[]` (20, exact order):
    `برخورد وسیله نقلیه با یک وسیله نقلیه`, `واژگونی و سقوط`, `خروج از جاده`, `برخورد وسیله نقلیه با شیء ثابت`, `ایجاد حریق`, `برخورد وسیله نقلیه با حیوان`, `چندبرخوردی`, `برخورد وسیله نقلیه با چند وسیله نقلیه`, `برخورد با وسیله پارک‌شده`, `برخورد وسیله نقلیه با موتورسیکلت`, `برخورد وسیله نقلیه با عابر`, `برخورد موتورسیکلت با دوچرخه`, `پرتاب سرنشین`, `برخورد موتورسیکلت با موتورسیکلت`, `برخورد وسیله نقلیه با دوچرخه`, `برخورد دوچرخه با عابر`, `برخورد موتورسیکلت با عابر`, `سقوط عابر`, `برخورد با سوارکار / سوارکاران`, `نامشخص`
  - `const ANALYSIS_SEVERITY = ["خسارتی","جرحی","فوتی در صحنه"] as const`
  - `const ANALYSIS_SEVERE = ["جرحی","فوتی در صحنه"] as const`
  - `const ANALYSIS_LIGHT = ["روز","طلوع","غروب","شب با روشنایی","شب بدون روشنایی"] as const`
  - `const ANALYSIS_NIGHT_LIT = "شب با روشنایی"`, `const ANALYSIS_NIGHT_UNLIT = "شب بدون روشنایی"`
  - `const ANALYSIS_WEATHER = ["صاف","ابری","بارانی","برفی","مه‌آلود","غبارآلود","باد شدید","طوفان شن"] as const`
  - `const ANALYSIS_VEHICLE_TYPES = ["سواری","وانت بار","موتورسیکلت","مینی‌بوس","اتوبوس","کامیونت","کامیون","تریلی","تانکر حمل مواد خطرناک","خودروی آتش‌نشانی","سایر"] as const`
  - `const ANALYSIS_CARGO_TYPES = ["بدون بار","مواد سوختی","محصولات کشاورزی","مصالح ساختمانی","مواد خطرناک","سایر"] as const`
  - `const CARGO_VEHICLE_TYPES = ["وانت بار","کامیونت","کامیون","تریلی","تانکر حمل مواد خطرناک"] as const`
  - `const ANALYSIS_MONTHS = ["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"] as const`
  - `const ANALYSIS_DAYS = ["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"] as const`
  - `const ANALYSIS_TITLES: Record<AnalysisKey, string>` (`تحلیل ماهانه تعطیلات`, `تحلیل ساعتی روز و هفته`, `تحلیل انواع برخورد`, `سهم شدت تصادف`, `شمار تصادفات`, `سهم تصادفات فوتی از شدید`, `تصادف در شب`, `نحوه و نوع برخورد`)
  - `labelKey(value: string): string` — Persian digit/label normaliser: `trim()`, `ي`→`ی`, `ك`→`ک`, remove `\u200c`, collapse all whitespace runs to one space (for alias lookup; also used to compare canonical labels).
  - `canonicalCollision(raw: unknown): string | null`
  - `canonicalSeverity(raw: unknown): string | null`
  - `canonicalLighting(raw: unknown): string | null`
  - `canonicalWeather(raw: unknown): string | null`
  - `canonicalVehicle(raw: unknown): string | null`
  - `canonicalCargo(raw: unknown): string | null`
  - Raw-value filter lists (each returns the stored raw names that canonicalise to the canonical value, including the canonical itself and every alias):
    `severityFilterValues(canonical: string): string[]`
    `collisionFilterValues(canonical: string): string[]`
    `lightingFilterValues(canonical: string): string[]`
    `weatherFilterValues(canonical: string): string[]`
    `vehicleFilterValues(canonical: string): string[]`
    `cargoFilterValues(canonical: string): string[]`
  - `isTemporalAnalysis(key: AnalysisKey): boolean`

**Alias tables (exact):**
- Severity: `خسارتی`→`خسارتی`; `جرحی`→`جرحی`; `فوتی`→`فوتی در صحنه`; `فوتی در صحنه`→`فوتی در صحنه`; anything else null.
- Lighting: `روز`→`روز`; `طلوع`→`طلوع`; `غروب`→`غروب`; `شب با نور کافی` / `شب با روشنایی`→`شب با روشنایی`; `شب با نور ناکافی` / `شب بدون روشنایی`→`شب بدون روشنایی`; anything else (`نامشخص`, empty, null) null.
- Weather: `صاف`→`صاف`; `ابری`→`ابری`; `بارانی`→`بارانی`; `برفی`→`برفی`; `مه الود` / `مه‌آلود`→`مه‌آلود`; `غبار الود` / `غبارآلود`→`غبارآلود`; `باد شدید`→`باد شدید`; `طوفان شن`→`طوفان شن`; anything else (`تگرگ`, `طوفانی`, `نامشخص`, empty, null) null.
- Vehicle: all 11 canonical values map to themselves; aliases `وانت`→`وانت بار`, `کشنده`→`تریلی`; `موتور سیکلت`→`موتورسیکلت` (also via labelKey); anything else null.
- Cargo: 6 canonical values map to themselves; no aliases.
- Collision: the 20 canonical values map to themselves; aliases:
  - `برخورد با وسیله پارک شده` → `برخورد با وسیله پارک‌شده`
  - `برخورد وسیله نقلیه با شی ثابت` → `برخورد وسیله نقلیه با شیء ثابت`
  - `چند برخوردی` → `چندبرخوردی`
  - `بر خورد موتورسیکلت با عابر` → `برخورد موتورسیکلت با عابر`
  - `برخورد وسیله نقلیه با وسیله نقلیه پارک شده` → `برخورد با وسیله پارک‌شده`
  - `برخورد با سوارکار /سوارکاران` → `برخورد با سوارکار / سوارکاران`
  - anything else (including null/empty) → `null` (rendered as `ANALYSIS_OFF_LIST` by the model).
  - Matching uses `labelKey` on both the canonical list and the alias table keys, so ZWNJ/space differences resolve automatically.

- [ ] **Step 1: Write failing pure assertions at the top of `back/test/oversight-analysis-test.ts`**

Start the file with `import "./patrol_ops_env.ts";`, `assertEquals`/`assert` from std asserts, and import from `../src/incident_report/oversight/analysis/analysisConstants.ts`. Assert:
- Each canonical list's length and exact membership: 20 collisions, 3 severities, 2 severe, 5 lighting, 8 weather, 11 vehicles, 6 cargo, 12 months, 7 days, 8 keys; `TEMPORAL_ANALYSES` equals `["count","fatal","night","impact"]`; `isTemporalAnalysis` true for all four and false for the overview four.
- Alias mapping examples: `canonicalSeverity("فوتی") === "فوتی در صحنه"`, `canonicalSeverity("فوتی در صحنه") === "فوتی در صحنه"`, `canonicalSeverity("نامشخص") === null`; `canonicalLighting("شب با نور کافی") === "شب با روشنایی"`, `canonicalLighting("شب با نور ناکافی") === "شب بدون روشنایی"`, `canonicalLighting("نامشخص") === null`; `canonicalWeather("مه الود") === "مه‌آلود"`, `canonicalWeather("غبار الود") === "غبارآلود"`, `canonicalWeather("تگرگ") === null`; `canonicalVehicle("وانت") === "وانت بار"`, `canonicalVehicle("کشنده") === "تریلی"`; `canonicalCargo("مواد خطرناک") === "مواد خطرناک"`; every alias from the list above maps to its canonical collision (including `برخورد وسیله نقلیه با وسیله نقلیه پارک شده`), and `canonicalCollision("ناموجود") === null`.
- `collisionFilterValues("برخورد با وسیله پارک‌شده")` contains `برخورد با وسیله پارک‌شده`, `برخورد با وسیله پارک شده`, `برخورد وسیله نقلیه با وسیله نقلیه پارک شده`; `lightingFilterValues("شب با روشنایی")` contains both `شب با روشنایی` and `شب با نور کافی`; `vehicleFilterValues("وانت بار")` contains `وانت بار` and `وانت`; `severityFilterValues("فوتی در صحنه")` contains `فوتی` and `فوتی در صحنه`; unknown canonical returns `[]`.

- [ ] **Step 2: Run it and verify failure**

Run: `cd back && deno test -A test/oversight-analysis-test.ts`
Expected: FAIL importing `analysisConstants.ts`.

- [ ] **Step 3: Implement `analysisConstants.ts`**

Implement `labelKey`, canonical maps built once from canonical + alias arrays (keyed by `labelKey`), the `*FilterValues` lookups over the same tables, and the constants. No model imports.

- [ ] **Step 4: Run pure assertions**

Run: `cd back && deno test -A test/oversight-analysis-test.ts`
Expected: PASS.

### Task 2: Request filter preparation and base population (pure + pipeline)

**Files:**
- Create: `back/src/incident_report/oversight/analysis/analysisFilters.ts`
- Create: `back/src/incident_report/oversight/analysis/analysisPipeline.ts`
- Test: `back/test/oversight-analysis-test.ts` (pure section)

**Interfaces:**
- Consumes: `analysisConstants.ts` (Task 1), `directionPattern` from `../pipeline.ts`, `normalizeNumberTokens` from `../filterValues.ts`, `type Document` from `@deps`.
- Produces in `analysisFilters.ts`:
  - `type AnalysisPeriodUnit = "month" | "year"`
  - `type AnalysisRequestFilters = { analysis: AnalysisKey; period: AnalysisPeriodUnit; impact: string; organizationId?: string; dateFrom?: string; dateTo?: string; sendFrom?: string; sendTo?: string; number?: string; type?: "damage" | "crash"; status?: "approved" | "completed"; severity?: string; collision?: string; officerIds?: string[]; travelDirection?: "WEST" | "EAST"; lighting?: string; weather?: string; vehicle?: string; cargo?: string; holidays: string[] }`
  - `const ANALYSIS_DATE_ERROR = "تاریخ نامعتبر است؛ تاریخ شمسی را با قالب سال/ماه/روز وارد کنید."`
  - `const ANALYSIS_RANGE_ERROR = "تاریخ شروع نباید پس از تاریخ پایان باشد."`
  - `const ANALYSIS_HOLIDAY_ERROR = "حداقل یک تاریخ در فهرست تعطیلات نامعتبر است."`
  - `const ANALYSIS_FILTER_ERROR = "مقدار فیلتر نامعتبر است."`
  - `isIsoCivilDate(value: unknown): value is string` — `^\d{4}-\d{2}-\d{2}$` AND a real calendar date (round-trips `moment(value, "YYYY-MM-DD", true)` / `toDate()` and formats back to the same string).
  - `prepareAnalysisFilters(set: Record<string, unknown>): AnalysisRequestFilters`:
    - `analysis` must be one of `ANALYSIS_KEYS` else throw `ANALYSIS_FILTER_ERROR`; `period` must be `"month"` or `"year"` else throw `ANALYSIS_FILTER_ERROR` (default `"month"` when absent).
    - `impact` defaults to `"all"`; when present must be `"all"` or a canonical collision (`ANALYSIS_COLLISIONS` includes it) else throw `ANALYSIS_FILTER_ERROR`.
    - `organizationId`: string as-is when present.
    - `dateFrom`/`dateTo`/`sendFrom`/`sendTo`: when present must be a string passing `isIsoCivilDate` else throw `ANALYSIS_DATE_ERROR`; both ranges must satisfy `from <= to` else throw `ANALYSIS_RANGE_ERROR`.
    - `number`: string, trimmed; omitted when blank.
    - `type`: must be `"damage"|"crash"` when present else throw `ANALYSIS_FILTER_ERROR`.
    - `status`: must be `"approved"|"completed"` when present else throw `ANALYSIS_FILTER_ERROR`.
    - `severity`/`collision`/`lighting`/`weather`/`vehicle`/`cargo`: trimmed string; must canonicalise via the matching `canonical*` helper to non-null else throw `ANALYSIS_FILTER_ERROR`; store the canonical label.
    - `officerIds`: string array filtered to non-empty; omitted when empty.
    - `travelDirection`: `"WEST"|"EAST"` only (ignore/omit anything else; validator already constrains it).
    - `holidays`: array of strings; every entry must pass `isIsoCivilDate` else throw `ANALYSIS_HOLIDAY_ERROR`; dedupe preserving first-seen order; default `[]`.
  - `analysisBaseMatch(scope: Record<string, unknown>): Document`:
    `{ $and: [scope, { review_status: { $in: ["approved", "completed"] } }, { date_of_accident: { $type: "date" } }] }` (always `$and` so a scope containing `$or` composes safely; drop empty scope terms if `Object.keys(scope).length === 0` but keep the two population terms).
- Produces in `analysisPipeline.ts`:
  - `tehranCivilDate(): Document` → `{ $dateToString: { format: "%Y-%m-%d", date: "$date_of_accident", timezone: "Asia/Tehran" } }`
  - `analysisMatch(filters: AnalysisRequestFilters, base: Document): Document` → returns `{ $and: [base, ...clauses] }` where clauses implement every active filter; `$expr` clauses (number tokens, `type`) are combined into one `$expr` (`$and` when multiple).
  - `buildAnalysisPipeline(filters: AnalysisRequestFilters, base: Document): Document[]` → `[ ...(filters.number ? [{ $addFields: { report_number_norm: analysisNumberExpression() } }] : []), { $match: analysisMatch(filters, base) }, analysisGroupStage(filters) ]`.
  - `baseBoundsPipeline(base: Document): Document[]` → `[{ $match: base }, { $group: { _id: null, min: { $min: tehranCivilDate() }, max: { $max: tehranCivilDate() } } }]`.
  - `analysisGroupStage(filters): Document` (exported for direct pure assertions; group shape per analysis listed below).

**Filter clause rules (`analysisMatch`):**
- `dateFrom`/`dateTo` → `date_of_accident: { $gte: moment(from).startOf("day").toDate(), $lte: moment(to).endOf("day").toDate() }` (only the present bounds).
- `sendFrom`/`sendTo` → the same range on `reported_at`.
- `number` tokens via `normalizeNumberTokens(filters.number)` → `$regexMatch` over `$report_number_norm` with `escapeRegex` equivalent (local helper identical to pipeline.ts) and `options: "i"`; combined with `$and` when several tokens. The number normalisation expression mirrors pipeline.ts (`$translate` Persian+Arabic digits, `ي`→`ی`, `ك`→`ک`, ZWNJ→space, lowercase, trim, `report_id` fallback `serial`).
- `type`: `{ $expr: { $eq: [{ $gt: [{ $size: { $ifNull: ["$facility_damage_dtos", []] } }, 0] }, true|false] } }` (`damage` → `true`, `crash` → `false`).
- `status` → `review_status: filters.status`.
- `severity` → `"type.name": { $in: severityFilterValues(filters.severity) }`.
- `collision` → `"collision_type.name": { $in: collisionFilterValues(filters.collision) }`.
- `officerIds` non-empty → `"officer._id": { $in: ids(officerIds) }` (valid ObjectIds only).
- `travelDirection` → two-clause `$or`: `{ travel_direction: { $regex: directionPattern(dir), $options: "i" } }` and `{ dynamic_answers: { $elemMatch: { question_key: { $regex: "(^|\\.)direction$" }, $or: [{ value: { $regex: directionPattern(dir), $options: "i" } }, { answer_name: { $regex: directionPattern(dir), $options: "i" } }] } } }`.
- `lighting` → `"light_status.name": { $in: lightingFilterValues(filters.lighting) }`.
- `weather` → `"air_statuses.name": { $in: weatherFilterValues(filters.weather) }`.
- `vehicle` → `$or` of `{ "vehicle_dtos.vehicle_type.name": { $in: vehicleFilterValues(filters.vehicle) } }` and `{ dynamic_answers: { $elemMatch: { question_key: { $regex: "(^|\\.)vehicleType$" }, $or: [{ value: { $in: vals } }, { answer_name: { $in: vals } }] } } }` where `vals = vehicleFilterValues(filters.vehicle)`.
- `cargo` → `$and` of two independent conditions: (a) `dynamic_answers` elemMatch with `question_key` regex `(^|\.)cargo$` and `$or` value/answer_name in `cargoFilterValues(filters.cargo)`; (b) cargo-eligible vehicle: `$or` of `"vehicle_dtos.vehicle_type.name": { $in: eligibleRaw }` and the dynamic vehicleType elemMatch with `eligibleRaw = CARGO_VEHICLE_TYPES.flatMap((c) => vehicleFilterValues(c))`. The two conditions may be satisfied by different vehicles/entries.
- Combine match clauses so two `$or` clauses never overwrite each other: collect `andClauses` (plain and `$or` objects) and push into `$and: [base, ...andClauses, ...(expr clauses as one $expr)]`.

**Group stage per analysis (`analysisGroupStage`):**
- `holiday`: `{ $group: { _id: tehranCivilDate(), n: { $sum: 1 } } }`
- `hour`: `{ $group: { _id: { day: { $dayOfWeek: { date: "$date_of_accident", timezone: "Asia/Tehran" } }, hour: { $hour: { date: "$date_of_accident", timezone: "Asia/Tehran" } } }, n: { $sum: 1 } } }`
- `collision`: `{ $group: { _id: "$collision_type.name", n: { $sum: 1 } } }`
- `severity`: `{ $group: { _id: "$type.name", n: { $sum: 1 } } }`
- `count`: `{ $group: { _id: tehranCivilDate(), n: { $sum: 1 } } }`
- `fatal`: `{ $group: { _id: { date: tehranCivilDate(), severity: "$type.name" }, n: { $sum: 1 } } }`
- `night`: `{ $group: { _id: { date: tehranCivilDate(), light: "$light_status.name" }, n: { $sum: 1 } } }`
- `impact`: `{ $group: { _id: { date: tehranCivilDate(), collision: "$collision_type.name" }, n: { $sum: 1 } } }`

- [ ] **Step 1: Add failing pure assertions to `back/test/oversight-analysis-test.ts`**

- `isIsoCivilDate`: `"2026-11-19"` true; `"2026-02-30"`, `"2026-11-19T00:00:00Z"`, `"2026/11/19"`, `""`, null false.
- `prepareAnalysisFilters`:
  - minimal `{ analysis: "holiday" }` → `{ analysis: "holiday", period: "month", impact: "all", holidays: [] }`.
  - unknown `analysis`, `period`, `impact`, `type`, `status`, unknown severity/collision/lighting/weather/vehicle/cargo → throws `"مقدار فیلتر نامعتبر است."`.
  - invalid date `"2026-13-01"` → throws `"تاریخ نامعتبر است؛ تاریخ شمسی را با قالب سال/ماه/روز وارد کنید."`.
  - `dateFrom > dateTo` or `sendFrom > sendTo` → throws `"تاریخ شروع نباید پس از تاریخ پایان باشد."`.
  - holidays `["2026-11-19","2026-11-19","2026-11-20"]` → `["2026-11-19","2026-11-20"]`; `["2026-11-31"]` → throws `"حداقل یک تاریخ در فهرست تعطیلات نامعتبر است."`.
  - aliases canonicalise: `severity: "فوتی"` → `"فوتی در صحنه"`; `lighting: "شب با نور کافی"` → `"شب با روشنایی"`; `vehicle: "وانت"` → `"وانت بار"`; `collision: "برخورد با وسیله پارک شده"` → `"برخورد با وسیله پارک‌شده"`.
  - trims `number`, drops blank number, dedupes/keeps valid officer ids, keeps `travelDirection: "WEST"`.
- `analysisBaseMatch({ "officer.level": "Patrol" })` has `$and` containing the scope, `review_status: { $in: ["approved","completed"] }` and `date_of_accident: { $type: "date" }`.
- Pipeline shape:
  - `buildAnalysisPipeline` for `holiday` with base match: first `$match` equals `analysisMatch`, next stage is the holiday `$group`; no `$unionWith`; no `$lookup`.
  - `hour` group uses `$dayOfWeek` and `$hour` with `timezone: "Asia/Tehran"`; every temporal/date group uses `$dateToString` with `timezone: "Asia/Tehran"` and format `%Y-%m-%d`.
  - `number: "۱۲ ي"` adds an `$addFields` stage **before** the `$match`, and the match `$expr` has two `$regexMatch` clauses; `type: "damage"` adds an `$expr` `$size` on `$facility_damage_dtos`; with both number and type, one `$expr` holds `$and` of all three.
  - `dateFrom/dateTo` produce `$gte`/`$lte` equal to `moment(...).startOf/endOf("day").toDate()`.
  - `travelDirection: "WEST"` produces a `$or` of the direction regex and the `dynamic_answers` elemMatch; `vehicle: "وانت بار"` produces a `$or` with `"vehicle_dtos.vehicle_type.name"` `$in` containing `وانت`; `cargo: "مواد خطرناک"` produces a nested `$and` with the cargo elemMatch and the eligible-vehicle `$or`.
  - `baseBoundsPipeline` groups min/max over the same Tehran civil-date expression.

- [ ] **Step 2: Run and verify failure**

Run: `cd back && deno test -A test/oversight-analysis-test.ts`
Expected: FAIL (modules missing / exports missing).

- [ ] **Step 3: Implement `analysisFilters.ts` and `analysisPipeline.ts`**

Implement exactly as specified. Reuse `directionPattern` from `../pipeline.ts` and `normalizeNumberTokens` from `../filterValues.ts`; keep local `escapeRegex`, `ids`, `localDayRange` copies small and documented.

- [ ] **Step 4: Run pure assertions**

Run: `cd back && deno test -A test/oversight-analysis-test.ts`
Expected: PASS.

### Task 3: Period generation and analysis model builders (pure)

**Files:**
- Create: `back/src/incident_report/oversight/analysis/analysisModel.ts`
- Test: `back/test/oversight-analysis-test.ts` (pure section)

**Interfaces:**
- Consumes: `analysisConstants.ts`, `type AnalysisRequestFilters` from `analysisFilters.ts`, `jalali-moment` (already a dep).
- Produces:
  - `type AnalysisPeriod = { key: string; label: string; startIso: string; endIso: string }`
  - `type AnalysisSeries = { name: string; values: Array<number | null> }`
  - `type AnalysisChart = { kind: "grouped-bar" | "bar" | "stacked-bar"; categories: string[]; series: AnalysisSeries[] } | { kind: "heatmap"; days: string[]; hours: number[]; matrix: number[][]; hourTotals: number[]; dayTotals: number[] } | { kind: "hbar"; items: Array<{ label: string; count: number; share: number | null }> }`
  - `type AnalysisKpi = { label: string; value: string }`
  - `type AnalysisTable = { headers: string[]; rows: Array<Array<string | number>> }`
  - `type AnalysisModel = { analysis: AnalysisKey; total: number; empty: boolean; kpis: AnalysisKpi[]; table: AnalysisTable; chart: AnalysisChart; periods: number }`
  - `type AnalysisGroupRow = { _id?: unknown; n?: number }` (shape returned by aggregation)
  - `formatAnalysisCount(value: number): string` — Persian digits with thousands grouping (`value.toLocaleString("fa-IR")` is acceptable in Deno; a manual grouping + Persian digit helper is equally fine and must match in tests).
  - `formatAnalysisPercent(numerator: number, denominator: number): string` — denominator 0 → `"—"`; else `(n * 100 / d).toFixed(1)` with Persian digits + `"٪"`.
  - `buildAnalysisPeriods(period: AnalysisPeriodUnit, bounds: { startIso?: string; endIso?: string }): AnalysisPeriod[]`:
    - `[]` if either bound missing/invalid or `startIso > endIso`.
    - Parse `startIso`/`endIso` as Gregorian civil dates via `moment(iso, "YYYY-MM-DD")` → `jYear()`/`jMonth()` (0-based); for `year` snap months to Farvardin (1); iterate months/years while `<= end`, capped at 5000 entries (stop when length reaches 5000); if end precedes start → `[]`.
    - For each month: `key = \`${jy}-${pad2(jm)}\``, `label = \`${ANALYSIS_MONTHS[jm-1]} ${jy}\``, `startIso` = Gregorian `YYYY-MM-DD` of Jalali `jy/jm/1`, `endIso` = Gregorian `YYYY-MM-DD` of Jalali `jy/jm/lastDay` (via `moment(\`${jy}/${jm}/1\`, "jYYYY/jMM/jDD").endOf("jMonth").format("YYYY-MM-DD")`).
    - For each year: `key = \`${jy}\``, `label = \`${jy}\`` (Persian digits OK — use `formatAnalysisCount(jy)` or `toPersianDigits(String(jy))`), `startIso` = Jalali `jy/01/01`, `endIso` = `moment(\`${jy}/01/01\`, "jYYYY/jMM/jDD").endOf("jYear").format("YYYY-MM-DD")`.
    - `periodKeyForCivilDate(period, iso)` (internal or exported): month → `jy-jm`, year → `${jy}`.
  - `buildAnalysisModel(input: { filters: AnalysisRequestFilters; total: number; groups: AnalysisGroupRow[]; periods: AnalysisPeriod[] }): AnalysisModel`

**Model rules per analysis (exact; KPI/table values are formatted strings, chart values stay raw numbers):**
- Common: `empty = total === 0`; `periods = periods.length` (0 for overview analyses). `groups` rows with `n` treated as count (`Number(row.n ?? 0)`).
- `holiday`:
  - JS: for each row `_id` is Tehran civil date `YYYY-MM-DD`; key by Jalali month (`jMonth()`), `isHoliday = Friday || holidays.includes(date)`. Friday = `moment(date, "YYYY-MM-DD").day() === 5`.
  - 12 buckets in `ANALYSIS_MONTHS` order: `{ label, holiday, regular }`; `holidayCount = Σ holiday`, `regularCount = total - holidayCount`.
  - KPIs: `[["کل تصادفات", fmt(total)], ["تصادفات تعطیل", fmt(holidayCount)], ["سهم تصادفات تعطیل", pct(holidayCount, total)], ["تصادفات غیرتعطیل", fmt(regularCount)]]`.
  - Table headers: `["ماه","تعطیل","غیرتعطیل","مجموع"]`; rows: `[monthLabel, fmt(h), fmt(r), fmt(h + r)]` for all 12 months.
  - Chart: `{ kind: "grouped-bar", categories: ANALYSIS_MONTHS, series: [{ name: "تعطیل", values: [...] }, { name: "غیرتعطیل", values: [...] }] }`.
- `hour`:
  - 7×24 `matrix` zero-initialised (day index Saturday-first); for each row: `day = (Number(_id.day) + 6) % 7`? **Careful:** Mongo `$dayOfWeek` is 1=Sunday…7=Saturday, so Saturday(7)→0, Sunday(1)→1, …, Friday(6)→6: `dayIndex = (_id.day % 7)` gives 7→0, 1→1, …, 6→6. Clamp hour `0..23`. Add `n`.
  - `hourTotals[h] = Σ_d matrix[d][h]`, `dayTotals[d] = Σ_h matrix[d][h]`.
  - KPIs: `[["کل تصادفات", fmt(total)], ["ساعت اوج", total ? \`${pad2(peakHour)}:۰۰\` with Persian digits : "—"], ["روز اوج", total ? ANALYSIS_DAYS[peakDay] : "—"], ["بیشترین تعداد در یک ساعت", fmt(maxHourTotal)]]`; on ties the first index wins (`indexOf(max)`).
  - Table headers: `["روز هفته", "۰۰:۰۰", "۰۱:۰۰", …, "۲۳:۰۰", "مجموع"]` (24 hour labels with Persian digits `pad2 + ":۰۰"`); rows: `[dayLabel, ...24 counts formatted, dayTotal formatted]`.
  - Chart: `{ kind: "heatmap", days: ANALYSIS_DAYS, hours: [0..23], matrix, hourTotals, dayTotals }`.
- `collision` / `severity`:
  - Canonicalise each group `_id` via `canonicalCollision` / `canonicalSeverity`; null → off-list bucket. Counts for every canonical option (zero when absent); off-list row appended only when its count > 0 (collision always includes all 20; severity all 3).
  - `most`: first maximum by count (ties keep canonical order); when total = 0, label «—».
  - Collision KPIs: `[["کل تصادفات", fmt(total)], ["نوع برخورد غالب", total ? mostLabel : "—"], ["تعداد نوع غالب", fmt(mostCount)], ["سهم نوع غالب", pct(mostCount, total)]]`.
  - Severity KPIs: `[["کل تصادفات", fmt(total)], ...first three categories (خسارتی، جرحی، فوتی در صحنه) each \`${fmt(count)} · ${pct(count, total)}\`]`.
  - Table headers `["عنوان","تعداد","سهم از کل"]`; rows `[label, fmt(count), pct(count, total)]`.
  - Chart `{ kind: "hbar", items: [{ label, count, share: total ? round1(count * 100 / total) : null }, ...] }` (share numeric percentage rounded to 1 decimal, `null` when total 0).
- `count`:
  - Map each group's `_id` civil date to period key (`periodKeyForCivilDate(filters.period, date)`); counts per period key; every generated period appears (zero when absent).
  - KPIs: `[["کل تصادفات", fmt(total)], ["تعداد دوره‌ها", fmt(periods.length)], ["بیشترین تعداد در دوره", fmt(maxCount)], ["میانگین در دوره", periods.length ? fmt1(total / periods.length) : "—"]]` (`fmt1` = one-decimal number with Persian digits).
  - Table headers `["دوره","شمار تصادفات"]`; rows `[period.label, fmt(count)]`.
  - Chart `{ kind: "bar", categories: period labels, series: [{ name: "تعداد تصادف", values: counts }] }`.
- `fatal`:
  - Per period: `injured` (`جرحی`), `fatal` (`فوتی در صحنه`), `severe = injured + fatal`; chart value = `severe ? round1(fatal * 100 / severe) : null`; `share` for table = `pct(fatal, severe)`.
  - Overall severe/fatal from all groups.
  - KPIs: `[["کل تصادفات", fmt(total)], ["تصادفات شدید", fmt(severe)], ["فوتی در صحنه", fmt(fatal)], ["سهم فوتی از شدید", pct(fatal, severe)]]`.
  - Table headers `["دوره","جرحی","فوتی در صحنه","شدید","سهم فوتی از شدید"]`; rows `[label, fmt(injured), fmt(fatal), fmt(severe), pct(fatal, severe)]`.
  - Chart `{ kind: "bar", categories: period labels, series: [{ name: "درصد فوتی از شدید", values: Array<number|null> }] }`.
  - Off-list severities count in `total` but in neither injured/fatal/severe.
- `night`:
  - Per group: `light = canonicalLighting(_id.light)`; lit = `ANALYSIS_NIGHT_LIT`, unlit = `ANALYSIS_NIGHT_UNLIT`; other values ignored for night series (but count in period total = sum of all that period's groups).
  - KPIs: `[["کل تصادفات", fmt(total)], ["تصادفات شب", fmt(nightTotal)], ["سهم شب از کل", pct(nightTotal, total)], ["شب بدون روشنایی", fmt(unlitTotal)]]`.
  - Table headers `["دوره","شب با روشنایی","شب بدون روشنایی","کل شب","کل تصادفات","سهم شب"]`; rows for every period incl. zeros.
  - Chart `{ kind: "grouped-bar", categories: period labels, series: [{ name: "شب با روشنایی", values: litCounts }, { name: "شب بدون روشنایی", values: unlitCounts }] }`.
- `impact`:
  - `all` mode: per period, per collision canonical category count; `hasOffList = groups.some(canonicalCollision(_id.collision) === null)`; table rows for every period × all 20 canonical options (plus off-list row only when `hasOffList`), row `[period.label, optionLabel, fmt(count), pct(count, periodTotal)]`. Chart `{ kind: "stacked-bar", categories: period labels, series: series for each category with total count > 0 (canonical order, off-list last) }`.
  - single mode (`filters.impact` is a canonical option): table rows every period for that option; chart `{ kind: "bar", categories, series: [{ name: option, values: counts }] }`.
  - KPIs: `[["کل تصادفات", fmt(total)], ["تعداد نوع انتخابی", fmt(pickedCount)], ["سهم از کل", pct(pickedCount, total)], ["تعداد دوره‌ها", fmt(periods.length)]]` where `pickedCount = all ? total : Σ counts of the selected option`.
  - `empty` data still yields the full zero periods/options table and chart.

- [ ] **Step 1: Add failing pure assertions to `back/test/oversight-analysis-test.ts`**

- `formatAnalysisCount(1234)` → `"۱٬۲۳۴"` (or whatever `toLocaleString("fa-IR")` produces in this Deno — assert the exact value from the chosen implementation; digits must be Persian `۱۲۳۴`), `formatAnalysisPercent(1, 0) === "—"`, `formatAnalysisPercent(1, 3)` starts with `۳۳٫۳`/`33.3` converted to Persian digits and ends with `٪` (assert exact chosen format: `(33.3)` → `"۳۳٫۳٪"` using Latin dot converted by Persian digits; note the prototype used `fa((n*100/d).toFixed(1))+"٪"` which yields `۳۳.۳٪` with ASCII dot — the assertion must match the implementation; use `.` as seen in the prototype).
- `buildAnalysisPeriods("month", { startIso: "2026-03-21", endIso: "2026-05-21" })` → keys `["1405-01","1405-02","1405-03"]` (Farvardin 1405 starts 2026-03-21), labels `فروردین ۱۴۰۵`/`اردیبهشت ۱۴۰۵`/`خرداد ۱۴۰۵`, first `startIso` `2026-03-21`, last end `2026-06-21` (Khordad end). `("year", { startIso: "2026-03-21", endIso: "2027-03-20" })` → single `{ key: "1405", label: "۱۴۰۵", startIso: "2026-03-21", endIso: "2027-03-20" }`. `{ startIso: "2026-06-01", endIso: "2026-05-01" }` → `[]`; missing bound → `[]`; a 5000+ month range returns exactly 5000 entries.
- `buildAnalysisModel` for each of the 8 analyses with small synthetic group rows:
  - `holiday` with two rows: a Friday 2026-11-20 (1405-08-29) and a non-Friday 2026-11-19 (1405-08-28) plus a manual holiday marking one other date; assert 12 table rows, Friday falls in `آبان`, KPI share and chart values.
  - `hour` with `{ _id: { day: 7, hour: 7 }, n: 2 }` (Saturday 07) and `{ _id: { day: 6, hour: 23 }, n: 1 }` (Friday 23); assert matrix[0][7] = 2, matrix[6][23] = 1, peak hour 7, peak day شنبه, day/hour totals, table header count 26 (day + 24 + total).
  - `collision` with one canonical, one legacy alias row and one unknown → 21 hbar items (20 + off-list), alias counted in canonical, off-list count 1; with only canonical rows → 20 items.
  - `severity` with `جرحی`, `فوتی`, `خارج` rows → categories `جرحی`, `فوتی در صحنه` + off-list; zero denominators give `"—"`.
  - `count` with periods `[m1, m2, m3]` and rows only in m2 → chart values `[0, n, 0]`, KPIs count 3 periods and average `total/3`.
  - `fatal` with one period having only `جرحی` (share `۰.۰٪`), one with `جرحی`+`فوتی` (share `۵۰.۰٪`), one empty (share `"—"`, chart value `null`).
  - `night` with `شب با نور کافی`, `شب با نور ناکافی`, `روز`, `غروب`, `نامشخص` rows → lit/unlit counted, others only in totals; empty period zero values.
  - `impact` all: 3 canonical + 1 off-list across two periods; table rows per period contain 20 canonical + off-list (when off-list present); stack series only options with count > 0 (+ off-list). Single option mode filters rows to that option, `bar` chart with one series.
  - Empty input (`total: 0`, `groups: []`) for every analysis: `empty: true`, zero/«—» KPIs, tables still contain all 12 months / 20 options / generated periods.

- [ ] **Step 2: Run and verify failure**

Run: `cd back && deno test -A test/oversight-analysis-test.ts`
Expected: FAIL (module missing).

- [ ] **Step 3: Implement `analysisModel.ts`**

Implement the helpers and dispatch exactly as specified. Keep all formatting helpers local; use `jalali-moment` only for Jalali conversions (`moment(iso, "YYYY-MM-DD")` for Gregorian civil date → `jYear()/jMonth()/jDate()`; `moment("jy/jm/jd", "jYYYY/jMM/jDD").format("YYYY-MM-DD")` for Gregorian civil date).

- [ ] **Step 4: Run pure assertions**

Run: `cd back && deno test -A test/oversight-analysis-test.ts`
Expected: PASS.

### Task 4: Act `getOversightAnalysis`, registration and declarations

**Files:**
- Create: `back/src/incident_report/oversight/getOversightAnalysis/getOversightAnalysis.val.ts`
- Create: `back/src/incident_report/oversight/getOversightAnalysis/getOversightAnalysis.fn.ts`
- Create: `back/src/incident_report/oversight/getOversightAnalysis/mod.ts`
- Modify: `back/src/incident_report/oversight/mod.ts`
- Modify: `back/declarations/selectInp.ts` (regenerated)
- Modify: `front/src/types/declarations/selectInp.ts` (copied)

**Interfaces:**
- Validator `getOversightAnalysisValidator()` using `object`, `optional`, `string`, `array`, `enums`, `objectIdValidation` from `@deps`:
  - `set: object({ organizationId: optional(objectIdValidation), analysis: enums(ANALYSIS_KEYS), period: optional(enums(ANALYSIS_PERIODS)), impact: optional(string()), dateFrom: optional(string()), dateTo: optional(string()), sendFrom: optional(string()), sendTo: optional(string()), number: optional(string()), type: optional(enums(["damage","crash"])), status: optional(enums(["approved","completed"])), severity: optional(string()), collision: optional(string()), officerIds: optional(array(objectIdValidation)), travelDirection: optional(enums(["WEST","EAST"])), lighting: optional(string()), weather: optional(string()), vehicle: optional(string()), cargo: optional(string()), holidays: optional(array(string())) })`
  - `get: object({})`
  - (`ANALYSIS_KEYS`/`ANALYSIS_PERIODS` are `as const` readonly tuples; if `enums()` rejects a readonly tuple, pass `[...ANALYSIS_KEYS]` / `[...ANALYSIS_PERIODS]`.)
- `getOversightAnalysisFn: ActFn`:
  1. `const set = (body.details.set ?? {}) as Record<string, unknown>;`
  2. `const { user }: MyContext = coreApp.contextFns.getContextModel() as MyContext;`
  3. `const filters = prepareAnalysisFilters(set);`
  4. `const scope = await resolveOversightScope(user as never, filters.organizationId);`
  5. `const base = analysisBaseMatch(scope);`
  6. `const collection = coreApp.odm.getCollection("accident");`
  7. Periods (only when `isTemporalAnalysis(filters.analysis)`):
     - bounds = `{ startIso: filters.dateFrom, endIso: filters.dateTo }`; if either is missing, run `collection.aggregate(baseBoundsPipeline(base)).toArray()` and fill the missing bound from `min`/`max` of the first row (strings `YYYY-MM-DD`); if no row, keep undefined.
     - `periods = buildAnalysisPeriods(filters.period, bounds)`.
     - Non-temporal → `periods = []`.
  8. `const groups = await collection.aggregate(buildAnalysisPipeline(filters, base)).toArray();`
  9. `const total = groups.reduce((sum, row) => sum + Number((row as { n?: number }).n ?? 0), 0);`
  10. `return buildAnalysisModel({ filters, total, groups: groups as AnalysisGroupRow[], periods });`
- `getOversightAnalysisSetup()` identical to `getOversightListSetup` (`schema: "incident_report"`, `actName: "getOversightAnalysis"`, `preAct: [setTokens, setUser]`, no `grantAccess`).
- Register in `oversightSetup()` in `back/src/incident_report/oversight/mod.ts`: import + call `getOversightAnalysisSetup();`.

- [ ] **Step 1: Add validator shape assertions to the pure section of `back/test/oversight-analysis-test.ts`**

Import the validator and assert: `structCreate`/`structAssert` accepts a full valid set; rejects an unknown key; rejects `analysis: "bogus"`; rejects `type: "defect"`; rejects `holidays: [123]`; accepts `get: {}`.

- [ ] **Step 2: Implement the act files and register**

Create the three files and update `oversight/mod.ts`. Follow the comments/house style of `getOversightList`.

- [ ] **Step 3: Regenerate declarations and copy**

Run: `cd back && deno check mod.ts`
Then: `cd back && TYPE_GENERATION=true SERVER_PORT=14098 deno run -A ./mod.ts` (stop once `back/declarations/selectInp.ts` is written), then `cp back/declarations/selectInp.ts front/src/types/declarations/selectInp.ts`.
Expected: `getOversightAnalysis` appears under `incident_report` with the camelCase `set` keys above; no other act names changed.

- [ ] **Step 4: Verify typecheck and action audit later in Task 6**

Expected: `deno check mod.ts` passes.

### Task 5: Real-DB act tests for all eight analyses

**Files:**
- Modify: `back/test/oversight-analysis-test.ts` (DB section)

Follow the harness of `back/test/oversight-list-test.ts`: `patrol_ops_env.ts` already sets up `MONGO_URI`/`DB_NAME` (`nejat_patrol_ops_test` default); reuse `makeToken`, `getAtcsWithServices()`, `coreApp.contextFns.addContexts`, `structCreate`/`structAssert`, `insertUser`, `insertOrg`, `orgRole`, and `accident.insertOne`/`incident_report.insertOne`. Use fresh orgs/roads/users per fixture group for isolation and clean up at the end (delete created docs or drop via the existing cleanup pattern; the test must be re-runnable with unique `RUN` labels).

**Interfaces:**
- Helper `analysisReport(set: Document, userId?: ObjectId): Promise<AnalysisModel>` invoking `getAtcsWithServices().main["incident_report"]["getOversightAnalysis"]` with the same preAct/validation flow as `listReports`.
- Helper `seedAnalysisAccident(targetOrg, targetRoad, extra: Record<string, unknown>)` inserting an `accident` with `review_status: "approved"`, a controlled `date_of_accident: new Date("2026-11-19T09:00:00+03:30")` (or per test), `reported_at`, and spreading `extra`; relations `organization`, `officer` (the test officer user), `road`.

- [ ] **Step 1: Add the DB tests**

1. **Population and authorization**: in a dedicated org insert approved, completed, submitted, under_review, returned, rejected accidents and one approved accident with `date_of_accident: null` plus one non-accident incident_report; assert `holiday` analysis totals only the approved + completed dated accidents (`total` equals 2, `empty: false`, `promises` count from groups matches); assert a Ghost/Manager/OrgHead with proper scope succeeds and an unauthorized level (e.g. `Employee` without patrol scope or a user with no roles) throws `شما اجازه مشاهده گزارشها را ندارید`. A Manager narrowing `organizationId` gets only that org's rows; a Manager omitting it sees no other org's rows.
2. **Holiday + manual holidays**: approved accidents on a Friday, a Thursday, and a Thursday included in `holidays`; assert the two holiday rows land in the `تعطیل` series, the manual date is honoured, and malformed `holidays` rejects with `حداقل یک تاریخ در فهرست تعطیلات نامعتبر است.`.
3. **Hour**: accidents at `2026-11-19T07:30:00+03:30` (Thursday 7) and `2026-11-21T23:00:00+03:30` (Saturday 23) and one at `2026-11-19T00:30:00+03:30`; assert matrix cells and that `2026-11-18T21:00:00Z` (Tehran 00:30 on 19th) counts in the right Tehran day/hour (timezone proof).
4. **Collision filter and canonicalisation**: approved accidents with `collision_type` relation/embedded names `برخورد با وسیله پارک شده`, `برخورد با وسیله پارک‌شده`, `چند برخوردی`, `ناموجود`; assert `collision` analysis counts the two park variants into the canonical option, `impact` with `collision: "برخورد با وسیله پارک‌شده"` returns only those two, and off-list shows only the unknown one. (`collision_type` is a relation in the model — check `back/models/accident.ts` for how tests embed it; seed using the same approach as existing tests e.g. `relations: { collision_type: { _ids: ... } }` or by inserting lookup rows; inspect `accident` model and `back/test` fixtures first.)
5. **Severity + fatal**: accidents `type.name` `خسارتی`, `جرحی`, `فوتی` (stored) and one missing `type`; assert severity counts `فوتی` under `فوتی در صحنه` and the missing one in off-list; `fatal` table/chart per period uses severe = جرحی + فوتی در صحنه and share; a period with only جرحی gives `۰.۰٪` and one with `فوتی` only gives `۱۰۰.۰٪`; a period with no rows gives `"—"` and `null` chart value; the year period option (`period: "year"`) has a single bucket.
6. **Night and lighting**: accidents with `light_status` `شب با نور کافی`, `شب با نور ناکافی`, `روز`, `نامشخص`; assert night groups lit/unlit, others excluded from night but included in period total; `lighting: "شب با روشنایی"` returns only the `شب با نور کافی` row (alias filter proves).
7. **Filters shared**: `type: "damage"` with a doc having non-empty `facility_damage_dtos` vs `crash`; `number` matching Persian/Arabic digits and `serial` fallback; `dateFrom/dateTo` and `sendFrom/sendTo` inclusive local-day bounds; `officerIds`; `travelDirection: "WEST"` with both `travel_direction` text and `dynamic_answers` direction; `weather: "مه‌آلود"` matching stored `مه الود`; `vehicle: "وانت بار"` matching typed `vehicle_dtos.vehicle_type.name: "وانت"` and dynamic `vehicleType`; `cargo: "مواد خطرناک"` matching dynamic cargo on a cargo-eligible vehicle and not matching on `سواری`; `status: "completed"` narrowing to completed only.
8. **Period bounds fallback and empty result**: with two approved accidents spanning two Jalali months and a filter that narrows to one accident, `count` still returns both months (one zero); a filter with no matches returns `empty: true`, `total: 0`, but the same periods; `dateFrom > dateTo` in the request is rejected by `prepareAnalysisFilters` (`تاریخ شروع نباید پس از تاریخ پایان باشد.`); a range covering > 5000 months is not issued (cap tested purely in Task 3).
9. **Table/CSV parity**: assert `model.table.headers` and first row shape for `count`, `fatal`, `night`, `impact` (all + single), `collision`, `severity`, `holiday`, `hour` match the spec headers.

- [ ] **Step 2: Run the backend tests one file at a time**

Run:
```bash
cd back
deno test -A test/oversight-analysis-test.ts
deno test -A test/oversight-list-test.ts
deno test -A test/oversight-review-bulk-test.ts
deno check mod.ts
```
Expected: all pass; DB test re-runs cleanly.

### Task 6: Frontend pure analysis module and test tool

**Files:**
- Create: `front/src/utils/review-analysis.ts`
- Create: `.workbuddy-ai/tools/review-analysis-test.py`
- Create: `.workbuddy-ai/tools/review-analysis.test.mjs`

**Interfaces:**
- Consumes: type-only imports from `@/services/report-sources` (`OversightAnalysisKey`, `OversightAnalysisPeriod`, `OversightAnalysisChart`, `OversightAnalysisModel`, `OversightAnalysisRequest`); runtime imports `parseJalaliInput`, `formatJalaliInput`, `toRequestDate` from `./review-queue` (note: use the relative specifier or `@/utils/review-queue`; the test tool rewrites it to `./review-queue.js` after transpile).
- Produces:
  - `type AnalysisAxis = "overview" | "temporal"`
  - `type AnalysisPageState = { axis: AnalysisAxis; key: OversightAnalysisKey; filters: AnalysisFilterValues; period: "month" | "year"; impact: string; holidays: string[]; holidayText: string; hidden: boolean }`
  - `type AnalysisFilterValues = { dateFrom?: string; dateTo?: string; sendFrom?: string; sendTo?: string; number?: string; type?: "damage" | "crash"; status?: "approved" | "completed"; severity?: string; collision?: string; officerId?: string; travelDirection?: "WEST" | "EAST"; lighting?: string; weather?: string; vehicle?: string; cargo?: string }` (named `AnalysisFilterValues` so it never collides with the `AnalysisFilters` component)
  - `type AnalysisChoice = { key: "type" | "status" | "severity" | "collision" | "officerId" | "travelDirection" | "lighting" | "weather" | "vehicle" | "cargo"; label: string; options: Array<{ value: string; label: string }> }`
  - Constants:
    - `ANALYSIS_AXIS_LABELS = { overview: "دید کلی", temporal: "مقایسه زمانی" }`
    - `ANALYSIS_KEYS: OversightAnalysisKey[]` (8 keys in prototype order)
    - `ANALYSIS_TABS: Record<AnalysisAxis, Array<{ key: OversightAnalysisKey; label: string }>>` using the exact labels: overview `تحلیل ماهانه تعطیلات`, `تحلیل ساعتی روز و هفته`, `تحلیل انواع برخورد`, `سهم شدت تصادف`; temporal `شمار تصادفات`, `سهم تصادفات فوتی از شدید`, `تصادف در شب`, `نحوه و نوع برخورد`.
    - `ANALYSIS_CHART_LABELS: Record<OversightAnalysisKey, string>` (same labels).
    - `ANALYSIS_DESCRIPTIONS: Record<OversightAnalysisKey, string>` — exact `AN_DESC` copy from the prototype (e.g. holiday «مقایسه تعداد تصادفات ثبتشده در روزهای تعطیل و غیرتعطیل به تفکیک ماه شمسی»; hour «توزیع تصادفات بر اساس ساعت وقوع و روز هفته به وقت ایران»; collision «فراوانی انواع برخورد بر اساس فهرست مصوب فرم تصادف»; severity «تعداد و سهم تصادفات به تفکیک شدت ثبتشده»; count «مقایسه تعداد تصادفات تأییدشده در دورههای زمانی»; fatal «نسبت تصادفات فوتی در صحنه به مجموع تصادفات جرحی و فوتی در صحنه»; night «مقایسه تعداد و سهم تصادفات در شب با روشنایی و بدون روشنایی»; impact «مقایسه زمانی انواع برخورد بر اساس همان فیلد مصوب نوع برخورد»).
    - `ANALYSIS_MONTHS` (12), `ANALYSIS_DAYS` (7 Saturday-first).
    - `ANALYSIS_SEVERITY` (3), `ANALYSIS_LIGHT` (5), `ANALYSIS_WEATHER` (8), `ANALYSIS_VEHICLE_TYPES` (11 incl. `موتورسیکلت`), `ANALYSIS_CARGO_TYPES` (6), `ANALYSIS_COLLISIONS` (20 exact strings from Task 1).
    - `ANALYSIS_RESPONSE_LABELS`? Keep selection labels only; skip extra.
    - `ANALYSIS_CHOICES: AnalysisChoice[]` in this order with labels and options:
      1. `type` — «نوع گزارش»: `{ value: "damage", label: "تصادف با آسیب به تجهیزات راه" }`, `{ value: "crash", label: "تصادف بدون آسیب به تجهیزات راه" }`
      2. `status` — «وضعیت بررسی»: `approved` → «تأییدشده در انتظار تکمیل», `completed` → «تکمیلشده»
      3. `severity` — «شدت تصادف»: 3 labels
      4. `collision` — «نوع برخورد»: 20 labels
      5. `officerId` — «مأمور گشت»: options supplied at render time (empty list in constant; or key with `options: []` and the component injects)
      6. `travelDirection` — «جهت حرکت»: `WEST` → «اهواز به بندر امام», `EAST` → «بندر امام به اهواز»
      7. `lighting` — «وضعیت روشنایی»: 5
      8. `weather` — «وضعیت آبوهوا»: 8
      9. `vehicle` — «نوع وسیله نقلیه»: 11
      10. `cargo` — «نوع بار»: 6
    - `ANALYSIS_DEFAULTS: AnalysisPageState = { axis: "overview", key: "holiday", filters: {}, period: "month", impact: "all", holidays: [], holidayText: "", hidden: false }`
    - `ANALYSIS_DATE_ERROR = "تاریخ نامعتبر است؛ تاریخ شمسی را با قالب سال/ماه/روز وارد کنید."`, `ANALYSIS_RANGE_ERROR = "تاریخ شروع نباید پس از تاریخ پایان باشد."`, `ANALYSIS_HOLIDAY_ERROR = "حداقل یک تاریخ در فهرست تعطیلات نامعتبر است."`, `ANALYSIS_REFRESH_MESSAGE = "تحلیل بر اساس آخرین گزارش‌های موجود به‌روزرسانی شد."`
  - Functions:
    - `parseAnalysisHolidays(text?: string): { dates: string[]; error: string | null }`: split on `/[\n,،؛]+/`, trim/filter empty, `toRequestDate` each (which accepts Persian digits), null → `{ dates: [], error: ANALYSIS_HOLIDAY_ERROR }`, else dedupe ISO preserving order.
    - `analysisHolidayText(dates: string[]): string`: each ISO `YYYY-MM-DD` → Jalali `formatJalaliInput({year,month,day})` joined by `"\n"`.
    - `toPersianDigits(value: string | number): string` (Persian digits for chips/display).
    - `normalizeAnalysisFilters(filters: AnalysisFilterValues): AnalysisFilterValues`: trims `number` (omits blank), normalizes each non-empty date via `formatJalaliInput(parseJalaliInput(value)!)` (assumes validated), trims/omits other strings.
    - `validateAnalysisFilters(filters: AnalysisFilterValues, holidayText?: string): string | null`: for each non-empty date field, invalid `parseJalaliInput` → `ANALYSIS_DATE_ERROR`; if both occurrence bounds and `from > to` (compare ISO via `toRequestDate`) or same for send → `ANALYSIS_RANGE_ERROR`; if `holidayText` provided and `parseAnalysisHolidays(holidayText).error` → that error; else null.
    - `toAnalysisRequest(state: Pick<AnalysisPageState, "key"|"filters"|"period"|"impact"|"holidays">, organizationId?: string): OversightAnalysisRequest`: emits `{ analysis: state.key, period: state.period, impact: state.impact, ...(organizationId ? { organizationId } : {}), dateFrom/dateTo/sendFrom/sendTo (ISO via toRequestDate when set), number (trimmed), type, status, severity, collision, lighting, weather, vehicle, cargo, officerIds: filters.officerId ? [filters.officerId] : undefined, travelDirection, holidays: state.holidays.slice() }`. Omit undefined/empty keys (holidays included only when non-empty).
    - `analysisFilterChips(filters: AnalysisFilterValues, officerNames?: Record<string, string>): string[]`: dates first (`وقوع: ${from || "ابتدا"} تا ${to || "انتها"}` only when at least one bound; normalized Jalali converted to Persian digits), send dates, number (`شماره گزارش: ${toPersianDigits(number)}`), then each choice in `ANALYSIS_CHOICES` order when its filter value is set: `${choice.label}: ${option.label or value}` (officer uses `officerNames?.[officerId] ?? officerId`, direction uses the option label, etc.).
    - `buildAnalysisCsv(model: Pick<OversightAnalysisModel, "table">): string`: `\uFEFF` + `[headers, ...rows]` cells: `String(cell ?? "")`, if `/^[=+\-@\t\r]/.test(text)` prepend `'`, wrap every cell in `"` and double inner `"`, rows joined `\r\n`, cells `,`.
    - `analysisCsvFilename(key: OversightAnalysisKey): string` → `Nejat_Analysis_${key}.csv`.
    - `axisForChart(key: OversightAnalysisKey): AnalysisAxis`.
    - `chartsForAxis(axis: AnalysisAxis)` → `ANALYSIS_TABS[axis]`.
    - `emptyAnalysisModel(key: OversightAnalysisKey): OversightAnalysisModel` → `{ analysis: key, total: 0, empty: true, kpis: [], table: { headers: [], rows: [] }, chart: { kind: "bar", categories: [], series: [] }, periods: 0 }` (used only when the transport returns `success: true` with no body; never computes counts).
    - `analysisMemory`: module-level `let currentState: AnalysisPageState | null = null; export const analysisMemory = { get state() { return currentState; }, save(state: AnalysisPageState) { currentState = state; } };` (not storage-backed).
  - The test tool `review-analysis-test.py` mirrors `review-center-test.py`: compiles `src/utils/review-analysis.ts` (and imports pull `review-queue.ts`), `MODULES = ("review-analysis.js", "review-queue.js")`, rewrites in `review-analysis.js` the import `from "@/utils/review-queue"` **or** `from "./review-queue"` to `from "./review-queue.js"`, copies `review-analysis.test.mjs`, runs node.

- [ ] **Step 1: Create the tool and failing assertions in `review-analysis.test.mjs`**

Assert:
- Constants: key counts (8), axis tabs (4 + 4), label/description strings exact for each key, all choice option orders/labels (20 collisions first/last, 11 vehicles includes موتورسیکلت, 6 cargo), `ANALYSIS_DEFAULTS` deep-equals the spec default state.
- `parseAnalysisHolidays("۱۴۰۵/۰۱/۰۱\n1405/01/01, 1405/01/02، 1405/01/03؛")` → dates `["2026-03-21","2026-03-22","2026-03-23"]` deduped; `"1405/01/01\nbad"` → error message; `""` → `{dates: [], error: null}`; `analysisHolidayText(["2026-03-21"]) === "1405/01/01"`.
- `validateAnalysisFilters`: invalid occurrence/send date message; reversed occurrence and send ranges message; holiday error passthrough; valid filters + blank holidays → null.
- `normalizeAnalysisFilters` trims number, normalizes Persian-digit Jalali dates to Latin `YYYY/MM/DD`, drops blanks.
- `toAnalysisRequest`: maps Jalali dates to ISO Gregorian, `officerId` → `officerIds: [id]`, omits unset keys, includes `analysis`, `period`, `impact`, `organizationId` only when given, includes holidays ISO.
- `analysisFilterChips`: dates/send/number/select chips order and labels; empty filters → `[]`; officer label from `officerNames`.
- CSV: starts with `\uFEFF`, rows separated by `\r\n`, cell values quoted, inner quotes doubled, formula strings starting `=`, `+`, `-`, `@`, tab, CR get a leading `'`, numbers/«—» untouched; filename exact.
- `axisForChart("fatal") === "temporal"`, `axisForChart("hour") === "overview"`; `emptyAnalysisModel`.
- `analysisMemory`: initial `state === null`; after `save`, `state` equals saved object; fresh module import (in a separate child run or by asserting null first) is not persisted to `localStorage` (no storage references in the module source).

- [ ] **Step 2: Run and verify failure**

Run: `python3 .workbuddy-ai/tools/review-analysis-test.py`
Expected: FAIL (module missing).

- [ ] **Step 3: Implement `review-analysis.ts` and update the tool rewrite step**

Implement the module as specified; add the import rewrite in the Python tool and run the tool.
Expected: PASS.

### Task 7: Frontend service types and server action

**Files:**
- Modify: `front/src/services/report-sources.ts`
- Create: `front/src/app/actions/incident_report/getOversightAnalysis.ts`

**Interfaces:**
- In `report-sources.ts`:
  - `export type OversightAnalysisKey = "holiday" | "hour" | "collision" | "severity" | "count" | "fatal" | "night" | "impact";`
  - `export type OversightAnalysisPeriodUnit = "month" | "year";`
  - `export type OversightAnalysisSeries = { name: string; values: Array<number | null> };`
  - `export type OversightAnalysisChart = { kind: "grouped-bar" | "bar" | "stacked-bar"; categories: string[]; series: OversightAnalysisSeries[] } | { kind: "heatmap"; days: string[]; hours: number[]; matrix: number[][]; hourTotals: number[]; dayTotals: number[] } | { kind: "hbar"; items: Array<{ label: string; count: number; share: number | null }> };`
  - `export type OversightAnalysisKpi = { label: string; value: string };`
  - `export type OversightAnalysisTable = { headers: string[]; rows: Array<Array<string | number>> };`
  - `export type OversightAnalysisModel = { analysis: OversightAnalysisKey; total: number; empty: boolean; kpis: OversightAnalysisKpi[]; table: OversightAnalysisTable; chart: OversightAnalysisChart; periods: number };`
  - `export type OversightAnalysisRequest = { organizationId?: string; analysis: OversightAnalysisKey; period?: OversightAnalysisPeriodUnit; impact?: string; dateFrom?: string; dateTo?: string; sendFrom?: string; sendTo?: string; number?: string; type?: "damage" | "crash"; status?: "approved" | "completed"; severity?: string; collision?: string; officerIds?: string[]; travelDirection?: "WEST" | "EAST"; lighting?: string; weather?: string; vehicle?: string; cargo?: string; holidays?: string[] };`
- In `getOversightAnalysis.ts`:
  - `"use server"`; imports `AUTH_COOKIE`, `cookies`, `AppApi`, `unwrapApiResponse`, `ReqType`, types above.
  - `type Act = ReqType["main"]["incident_report"]["getOversightAnalysis"];`
  - `export async function fetchOversightAnalysis(request: OversightAnalysisRequest): Promise<OversightAnalysisModel>`: build `const set: Act["set"] = { ...request };` (explicit key list to keep the literal type-checked like `getOversightList.ts`), send to `act: "getOversightAnalysis"` with `details: { set, get: {} }` and token; `const body = unwrapApiResponse<Partial<OversightAnalysisModel> | undefined>(response);` return a complete model: `const fallback = emptyAnalysisModel(request.analysis); return { analysis: body?.analysis ?? fallback.analysis, total: body?.total ?? 0, empty: body?.empty ?? fallback.empty, kpis: body?.kpis ?? [], table: body?.table ?? fallback.table, chart: body?.chart ?? fallback.chart, periods: body?.periods ?? 0 };` (import `emptyAnalysisModel` from `@/utils/review-analysis`; if the import direction causes a cycle, inline the fallback literal — it is a value-only fallback, not a count computation).

- [ ] **Step 1: Add types and the action**

Implement as above.

- [ ] **Step 2: Typecheck**

Run: `cd front && ./node_modules/.bin/tsc --noEmit -p tsconfig.json`
Expected: no errors from the new/modified files (the new page/components land in later tasks; if declarations were regenerated in Task 4, the act key exists).

### Task 8: Routes, navigation, icon, page shell and chrome hiding

**Files:**
- Modify: `front/src/utils/patrol-manager-routes.ts`
- Modify: `front/src/utils/panel-nav.ts`
- Modify: `front/src/components/system/panel-icons.tsx`
- Modify: `front/src/components/system/PanelShell.tsx`
- Create: `front/src/app/patrol-manager/analysis/page.tsx`
- Modify: `.workbuddy-ai/tools/panel-routing.test.mjs` (assertions)

**Interfaces:**
- `patrolManagerRoutes.analysis = (): string => "/patrol-manager/analysis"`.
- `PATROL_MANAGER_NAV` «بررسی» section items gain `{ href: "/patrol-manager/analysis", label: "تحلیل‌ها", icon: "chart" }` (after archive, before map, per ch. 2 nav order).
- `PanelIconName` union gains `"chart"`; `PATHS.chart = ["M4 20V10M10 20V4M16 20v-7M22 20H2"]` (bar chart; keep stroke style consistent with sibling paths).
- `PanelShell`:
  - `import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";`
  - `const hideChrome = panel === "patrol-manager" && pathname === patrolManagerRoutes.analysis();`
  - Sidebar `<aside>`: when `hideChrome` render with `className="hidden"` (no `lg:block`); otherwise existing classes. Same for the header `<header>` (render with `hidden` when `hideChrome`; keep it mounted). All mobile nav blocks guarded by `hasSidebar && !hideChrome && ...`.
  - Content `<main className="min-w-0 flex-1">` unchanged.
- `front/src/app/patrol-manager/analysis/page.tsx`: mirror the sibling pages (`archive/page.tsx`): client page rendering `<Suspense fallback={<PageSkeleton />}><ReviewAnalysisView /></Suspense>`; import `ReviewAnalysisView` from `@/components/patrol/analysis/ReviewAnalysisView`.
- `panel-routing.test.mjs`: add `eq("patrol-managerRoutes.analysis()", patrolManagerRoutes.analysis(), "/patrol-manager/analysis");` and `patrol-manager nav links the analysis screen` checking `patrolManagerNavIds.includes("/patrol-manager/analysis")`; also assert the nav item label/icon via `PANEL_NAV["patrol-manager"]` (`filterPanelSections(...)` items contain `{ href: ".../analysis", label: "تحلیل‌ها", icon: "chart" }`).

- [ ] **Step 1: Update panel routing assertions first**

Add the assertions; run `python3 .workbuddy-ai/tools/panel-routing-test.py` and confirm failure (R1 fails on the dead href until the page exists, and route assertion fails).

- [ ] **Step 2: Implement route, nav, icon, PanelShell and page**

Implement the files above. The page imports `ReviewAnalysisView`, which is created in Task 9; to keep this task typecheckable, either create a minimal placeholder `ReviewAnalysisView` in this task (overwritten in Task 9) or implement Task 9 before running `tsc`. Prefer creating the placeholder file path with the final component signature (`export function ReviewAnalysisView() { return null; }`) in this task and replacing it in Task 9.

- [ ] **Step 3: Verify**

Run: `python3 .workbuddy-ai/tools/panel-routing-test.py`
Expected: PASS (all R-checks, including R1 with the new page route and R6 no hand-built panel URLs).

### Task 9: Analysis components

**Files:**
- Create: `front/src/components/patrol/analysis/AnalysisFilters.tsx`
- Create: `front/src/components/patrol/analysis/AnalysisCharts.tsx`
- Create: `front/src/components/patrol/analysis/AnalysisTable.tsx`
- Create (replace placeholder): `front/src/components/patrol/analysis/ReviewAnalysisView.tsx`

**Interfaces:**
- `AnalysisFilters` props:
  `{ analysis: OversightAnalysisKey; filters: AnalysisFilterValues; holidayText: string; officerOptions: Array<{ value: string; label: string }>; officerError: boolean; loading: boolean; onApply(next: AnalysisFilterValues, holidays: string[], holidayText: string): void; onReset(): void }`
  - Local draft state initialised from `filters` + `holidayText` and reinitialised whenever those applied props change (so apply/reset refresh the draft); un-applied edits are discarded when the panel remounts (hide toggle unmounts it).
  - Layout: `<aside>` heading «فیلترهای تحلیل», hint «فیلترها در هر هشت تحلیل مشترک هستند.», section «فیلترهای اصلی» with:
    - «تاریخ شروع تصادف», «تاریخ پایان تصادف», «شماره گزارش» (text/MyInput; dates as LTR text inputs or `PatrolDateField` matching the project date pattern; placeholder `۱۴۰۵/۰۱/۰۱`),
    - single-selects for `ANALYSIS_CHOICES` in order with first option `{ value: "", label: "همه" }`, officer select built from `officerOptions` (error note when `officerError` but keep current selection),
    - section «زمان ارسال گزارش» with «از تاریخ ارسال», «تا تاریخ ارسال»,
    - section «تقویم تعطیلات» only when `analysis === "holiday"`: help «جمعه‌ها خودکار تعطیل محسوب می‌شوند. تاریخ سایر تعطیلات رسمیِ تأییدشده را وارد کنید (هر خط یک تاریخ شمسی).», textarea `id="an-holidays"` `dir="ltr"` placeholder `۱۴۰۵/۰۱/۰۱`,
    - error `<p role="alert">` with the validation message,
    - buttons «اعمال فیلترها» (`Button` primary, disabled while `loading`; calls `validateAnalysisFilters(draft, holidayDraft)`; on error set local error; else `const parsed = parseAnalysisHolidays(holidayDraft)`; `onApply(normalizeAnalysisFilters(draft), parsed.dates, analysisHolidayText(parsed.dates))`) and «پاک کردن فیلترها» (secondary; calls `onReset()` — resets common filters only; the view keeps holidays/period/impact/chart/axis).
  - Dates inputs are `dir="ltr"` and accept Persian digits (placeholder `۱۴۰۵/۰۱/۰۱`).
- `AnalysisCharts` props: `{ chart: OversightAnalysisChart }`
  - `"use client"`; `const palette = usePalette();`
  - `grouped-bar` / `bar` / `stacked-bar`: vertical columns built with CSS/HTML (no new dependency): legend with series names and colour swatches `palette["chart-1"]`… cycling 5 + `chart-6`…, category labels below, value labels for non-zero values, `null` rendered as `—` (fatal shares), `title` tooltips `${category} · ${series.name}: ${value}`; container `role="img"` with `aria-label` («نمودار ستونی؛ دادههای دقیق در جدول زیر» / «نمودار انباشته انواع برخورد در هر دوره؛ جزئیات در جدول»). Bars heights: for `fatal` series values are 0–100 → height `value%`; for counts share of max → `value/max * 100%`; stacked segments widths=counts and heights share of period total? Spec: stacked chart per period, segments heights relative to max period total? In prototype `anImpactStack` each segment height = `v / max(period totals) * 100%`, stacked vertically. Implement per that.
  - `hbar`: rows `[label, track with bar width count/max, value label count (or share %) when chart is severity?]` — `hbar.items` items render label, bar width by count/max using palette `chart-1` (or cycling for collision?), value label: count; percent label in table. Per prototype severity bars show share percent label, collision bars show count label; include both? Chart union has no flag; render count label and share percent label (e.g. `num · pct` or `pct` for severity). Simpler and consistent with spec `{label,count,share}`: show `count` and `share` formatted (`formatPercentLabel(share)` using Persian digits + `٪`, `—` when null). Accessible labels via `title`.
  - `heatmap`: grid with hour headers 00–23, day rows `ANALYSIS_DAYS`, each cell `count` text (Persian digits), background `palette["chart-1"]` with opacity `0.18 + 0.82 * count/max` when count > 0 else `palette["surface-sunken"]`; text colour `palette["on-brand"]` when count > 0 else `palette["fg-muted"]`; cell `title` `${day}، ساعت ${hour}: ${count}`; container `role="img"` aria-label «نقشه حرارتی ساعت و روز هفته».
  - Use Persian digit formatting helper (import `toPersianDigits` from `@/utils/review-analysis`) — no hardcoded colours; only palette keys.
- `AnalysisTable` props: `{ table: OversightAnalysisTable }`
  - scrollable wrapper (`overflow-x-auto`) + `<table>` with `headers` as `<th scope="col">` and rows rendering `toPersianDigits` for numeric strings? Cells are already formatted strings from the server; render as strings.
- `ReviewAnalysisView`:
  - `"use client"`; state initialised from `analysisMemory.state ?? ANALYSIS_DEFAULTS` (all fields as separate `useState` or one state object); a `useEffect` on `[axis, key, filters, period, impact, holidays, holidayText, hidden]` calls `analysisMemory.save({ axis, key, filters, period, impact, holidays, holidayText, hidden })` so every change survives chart/axis switches and remounts.
  - `const { orgId } = usePanelScope();`
  - Officer options: fetch `getPatrolOfficers({ set: { page: 1, limit: 200, is_active: true }, get: { _id: 1, first_name: 1, last_name: 1, personnel_code: 1 } })` once (same parse as `ReviewQueueFilters`: `unwrapApiResponse` + rows; label full name + personnel code; `officerError` on failure); build `officerNames` map for chips.
  - Fetch effect: cancel on cleanup; `fetchOversightAnalysis(toAnalysisRequest({ key, filters, period, impact, holidays }, orgId))`; store `model`, `loading`, `error` (`getPatrolErrorMessage`); on error keep previous model or show `RetryErrorBox` with retry; dependencies `[key, filters, period, impact, holidays, orgId, reloadToken]`.
  - Refresh: `onClick` increments `reloadToken`; when the subsequent fetch succeeds show `toast.success(ANALYSIS_REFRESH_MESSAGE)`. Use a ref to know the pending refresh; a simpler implementation: `const refresh = () => { setRefreshing(true); setReloadToken(t => t + 1); }` and in the fetch success branch `if (refreshing) { toast.success(ANALYSIS_REFRESH_MESSAGE); setRefreshing(false); }`.
  - Export: `const csv = buildAnalysisCsv(model); const blob = new Blob([csv], { type: "text/csv;charset=utf-8" }); download via anchor with `analysisCsvFilename(model.analysis)`; revoke URL after a timeout; disabled while `loading || !model`.
  - Layout:
    - breadcrumb: `تحلیل‌ها › نمودارها › ${ANALYSIS_AXIS_LABELS[axis]} › ${ANALYSIS_CHART_LABELS[key]}`
    - top nav row: active «نمودارها» button and disabled «نقشه‌ها» button (`disabled title="خارج از محدوده این نسخه"`).
    - axis tabs (دید کلی / مقایسه زمانی): clicking sets `axis` and `key = ANALYSIS_TABS[nextAxis][0].key`.
    - chart tabs for the active axis: clicking sets `key`.
    - layout: `<aside>` (AnalysisFilters, unmounted when `hidden`) + `<section>` main content.
    - heading: title `ANALYSIS_CHART_LABELS[key]`, description `ANALYSIS_DESCRIPTIONS[key]`, action buttons: «نمایش فیلتر» / «مخفی کردن فیلتر» (toggles `hidden`), «دانلود CSV», «بارگذاری مجدد» (success button).
    - applied-filter summary: heading «فیلترهای اعمال شده» + count `${n} فیلتر فعال` (Persian digits), chips: static «آزادراه اهواز – بندر امام», «فقط تصادفات تأییدشده», then `analysisFilterChips(filters, officerNames)`; when no dynamic chips show «همه بازه‌های زمانی و دستهها».
    - period/impact controls above the chart for temporal analyses: «تفکیک زمانی» select (`month` ماهانه / `year` سالانه) bound to `period`; for `impact`: «نوع برخورد در نمودار» select with `همه انواع برخورد` + 20 canonical collisions bound to `impact`. Changing either re-fetches.
    - KPI cards from `model.kpis` (`<span>` label + `<strong>` value).
    - note: «منبع: تصادفات تأییدشده در انتظار تکمیل و تکمیلشدهٔ ثبتشده در سامانه.»
    - when `model.empty`: notice «هیچ تصادف تأییدشدهای مطابق فیلترهای انتخابی وجود ندارد.» (still render chart/table below per spec: model still produces zero categories/periods — render them too, or render the empty notice above the chart; keep both).
    - loading state: existing skeleton/spinner pattern; error state: `RetryErrorBox` with retry incrementing `reloadToken`.
    - chart panel heading `ANALYSIS_CHART_LABELS[key]` + `AnalysisCharts chart={model.chart}`; table panel heading «جدول دادههای نمودار» + `AnalysisTable table={model.table}`.
  - Reset: `setFilters({})` only (keep axis, key, period, impact, holidays, holidayText, hidden); on apply: `setFilters(next); setHolidays(dates); setHolidayText(text)`.
  - Use semantic Tailwind tokens only (`bg-surface`, `border-line`, `text-fg`, `text-fg-muted`, `tint-*`, `bg-canvas`, `bg-surface-sunken`, etc.) consistent with `components/patrol/ui.tsx`.

- [ ] **Step 1: Implement filters, charts, table**

Create the three files with the props above. Reuse `Button`, `MyInput`, `PatrolDateField`/text inputs and `getPatrolErrorMessage`/`unwrapApiResponse`; no new dependencies.

- [ ] **Step 2: Implement `ReviewAnalysisView.tsx`**

Replace the placeholder with the full client view as specified. Keep all Persian copy verbatim.

- [ ] **Step 3: Typecheck and lint**

Run: `cd front && ./node_modules/.bin/tsc --noEmit -p tsconfig.json && ./node_modules/.bin/next lint`
Expected: typecheck clean; lint only the pre-existing three warnings (`TemporalTotalReasonChart.tsx`, `SeedTrafficZonesModal.tsx`, `select-styles.ts`).

- [ ] **Step 4: Theme audit**

Run: `python3 .workbuddy-ai/tools/theme-audit.py`
Expected: no new violations from the analysis components (no hardcoded hex/rgb/palette classes; palette read through `usePalette()`).

### Task 10: Full Phase 4 verification and audit

**Files:** no code changes unless a gate fails.

- [ ] **Step 1: Backend format/check and tests one file at a time**

Run:
```bash
cd back
deno check mod.ts
deno test -A test/oversight-analysis-test.ts
deno test -A test/oversight-list-test.ts
deno test -A test/oversight-review-bulk-test.ts
deno test -A test/review-edit-test.ts
deno test -A test/review-edit-policy-test.ts
```
Expected: all pass.

- [ ] **Step 2: Frontend pure and invariant checks**

Run:
```bash
python3 .workbuddy-ai/tools/review-analysis-test.py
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
Expected: typecheck clean; lint only the three pre-existing warnings.

- [ ] **Step 4: Confirm model boundary and declarations**

Run:
```bash
git diff --exit-code -- back/models
cmp -s back/declarations/selectInp.ts front/src/types/declarations/selectInp.ts
```
Expected: both exit 0.

- [ ] **Step 5: Report limitations with the implementation summary**

Report exactly the spec's limitation rows: no official holiday calendar feed (Friday + manual list only), verification is by seeded fixtures in the DB test DB because the live `nejat` corpus has no approved/completed accidents, `vehicle_dtos.vehicle_type.name` is nil on legacy rows so the vehicle filter only narrows rows carrying a type (typed or dynamic), cargo only from `dynamic_answers` cargo + cargo-eligible vehicle, no spatial analysis / map in this panel, no analysis of non-accident reports, no click-to-filter on bars, share formatting «—» on zero denominators.
