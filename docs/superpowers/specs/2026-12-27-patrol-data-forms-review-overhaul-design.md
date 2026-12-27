# Patrol reports, forms and review workflow overhaul — Design

Date: 2026-12-27
Status: Draft for approval (approaches chosen by the user: 1A, 2A, 3A, 4a+4b)

## 1. Intent and why

The Ahvaz–Bandar Imam Freeway (`AHR`) patrol console is live with 88 reports, but the data and the form pipeline around them are half-finished:

1. **Reports carry no canonical geography.** All 88 reports have `province = null` and `city = null`; 16 have no `organization` and 12 no `road`. Road and organization can only store a province (`road` only), so a report's city cannot be derived from its road/org.
2. **The accident form is not model-backed.** The only active AHR accident form (`6b278aec885d840388ab6514`, v2) is the QA fixture verbatim: every option is a literal slug (`property`, `outbound`, `right_shoulder`, …), only `date_of_accident` is bound to the model. Its answers land in `dynamic_answers`, not in typed relations, so charts/oversight read nulls. A malformed draft incident form (`6ae4f1ae355348f4510076d7`, v1 — swapped labels, wrong option types and bindings) is waiting to be activated.
3. **The form builder hides what bindings/options mean.** `RefSelect` uses `react-select/async` with `cacheOptions` and caches the initial empty option list, so dropdowns can stay empty. `BindingEditor` lists raw snake_case relation paths only; `FieldEditor` does not state where options come from.
4. **The review editor refuses features the data model now needs.** It shows "not supported in the current data model" notes for: rejecting a report (no `rejected` status), editing form answers (accident has no `form_answers`/`form_definition_id` at all; incident_report does), "توضیحات دفتر" / office notes, and croquis series/serial + completion lock; the admin case screens say rejected cases cannot be restored.

The goal is to finish those four areas end to end (backend model/act, backfill of existing data, seed forms, frontend, tests, deploy) so the console stops explaining gaps and starts doing the work.

## 2. Goals

- **G1 (1A).** Both `road` and `organization` can store `province` + `city`; `RoadForm` / `OrganizationForm` offer cascading province/city selects; `accident.add`, `incident_report.add` and the backfill derive missing `provinceId`/`cityId` (and `roadId`/`organizationId` where resolvable) from the road, then the organization.
- **G2 (2A).** Fix `RefSelect`; make bindings and option sources readable in the form builder; rebuild the AHR accident form with reference-model options and bindings to matching `accident` fields; replace the malformed draft equipment/facilities damage form with a correct, active `incident_report` form.
- **G3 (3A).** One idempotent, dry-run-capable backend maintenance act backfills all existing `accident` and `incident_report` rows: geography/org/road, typed relations/pure fields mapped from historic `dynamic_answers` by explicit id tables, date+time recombination, accident form provenance, and `form_answers` reconstruction.
- **G4 (4a+4b).**
  - Add `rejected` review status with `reject` (reason code + note + duplicate reference) and `restore` transitions, in the shared state machine, single and batch acts, review status maps, oversight filters, and admin screens.
  - Add `office_notes` (both models) and accident `sketch_series`/`sketch_serial` (digits-only strings, leading zeros preserved) as "office" fields editable until `completed`; completing an accident requires both sketch fields.
  - Add accident `form_definition_id`/`form_title`/`form_icon`/`form_version`/`form_answers` (parity with `incident_report`), persist them in `accident.add`, forward them from mobile, and add a review act + editor to edit a report's form answers against its stored definition (recomputing bound fields and `dynamic_answers`).
  - Remove these `UnavailableNote`s: reject unsupported, croquis series/serial + completion lock, office notes, form answers editing, and rejected restore in admin cases/modal.

## 3. Non-goals

- **4c warnings stay untouched:** `VehicleEditor` (cargo/damage rows), `DamageEditor` (facility damage detail rows/units), `AttachmentEditor` (real file delete / ZIP export), `AdminListsTab` (active/inactive base-list values). They keep their current `UnavailableNote`s.
- No cleanup/merge of duplicate or mojibake catalogue rows (`collision_type` "خروج از جاده" ×2 incl. `6b2ee547e573402b375a725a` with corrupted name, `shoulder_status` "شانه ندارد" ×2, `road_surface_condition` duplicates). The backfill maps by id to the clean record and reports duplicates in a note; data hygiene is a later task.
- No change to analytics formulas/charts, insurance letter, map, or mobile UI beyond the mapper/typing changes listed.
- No new `rejected` sync status (sync already has one); this is only the review lifecycle.
- The bundled mobile default accident form (`qaAccidentFormDefinition`) stays literal/offline; it is not converted to reference options.
- 4c features, croquis status/date/notes beyond series/serial, and vehicle-level "نوع بار" typed storage are out of scope.

## 4. Anti-goals

- Do not hardcode Mongo ids in code paths that run in every environment (seeds resolve provinces/cities by name; the backfill mapping table is id-based **only for the existing catalogue ids in this deployment** and is explicit/auditable, with names for readability).
- Do not overwrite existing typed report values, existing relations, operator-edited non-demo forms, or raw `dynamic_answers` during backfill.
- Do not mutate an existing form document's `definition` in place when it has been used: reports reference `form_definition_id` + `form_version`, so replacement is archive-old + new document + activate.
- Do not break the existing seed contract by default: upgrading demo forms requires an explicit `upgradeForms` flag; repeated seed without it stays idempotent and non-destructive.
- Do not leak raw ids to the reviewer UI without human-readable labels.

## 5. Constraints found in the codebase

- `back/models/accident.ts` has **no** `form_definition_id`, `form_title`, `form_icon`, `form_version`, `form_answers` — only `dynamic_answers`. `incident_report` has all of them (`form_definition_id` required). Mobile `formAnswersToDraftData` deliberately does not send the form keys for accidents and `buildAccidentAddSet` drops them. This must be fixed as part of G4 before form-answer editing can work for (the majority source) accidents.
- Lesan relations cannot live inside embedded arrays; `dynamic_answers` holds raw ObjectIds/names. Relation updates must go through `model.addRelation` (replace for single), pure fields through `$set`.
- `form_definition.activate` re-validates structure, bindings (`checkBindings`: relation/pure/dto keys exist, arity matches, server-owned relations excluded) and requires every referenced model to have ≥1 record. `plaque_type` currently has **0** records, so a reference field on `plaque_type` would make the form un-activatable — keep plate type literal.
- `REFERENCE_MODEL_NAMES` already includes `motion_direction`, `position`, `type`, `collision_type`, `light_status`, `air_status`, `vehicle_type`, `equipment_damage`, `road_defect`, `road_surface_condition`, `road_situation`, `shoulder_status`, `incident_severity`, `city`, etc.; all except `plaque_type` have records in this deployment.
- Existing acts to mirror: `city_zone.backfillCityZones` (dry-run/limit/summary), `user.cleanupDemoSeed` (Manager/Ghost gate, ad-hoc `get` shape with optional fields), `user.seedDemoOrganization` (registered-act execution and idempotency), `accident/reviewUpdate` and `incident_report/reviewUpdate` (optimistic `expectedUpdatedAt`, relation apply, policy refusal).
- `mobile/src/app/incident/form.tsx` already omits `formId` for the bundled synthetic form (`000000000000000000000000`); `getForPatrol` resolves reference options server-side for any definition id (including archived ones, as long as the org matches) and returns `{ form, options, version }`, stripping whitelists.
- Type declarations are generated in `back/declarations/selectInp.ts` and copied to `front/src/types/declarations/selectInp.ts`; mobile type-checks against the backend copy.
- Ops: VPS `46.245.98.207`, front pm2 port 3044 proxies backend port 1400; front must be rebuilt after changes. Local tests use `back/test/patrol_ops_env.ts` (first import) and a local mongod.

## 6. Approaches (user-picked)

| Area | Options presented | Pick | Why |
|---|---|---|---|
| 1. Province/city storage & attribution | **1A** both road and org store province+city, forms cascade, report add derives from road→org; 1B road only; 1C hardcode AHR | **1A** | Reports need city; roadless municipality orgs still need province/city; derivation stays data-driven and works for future orgs. |
| 2. Builder + AHR forms | **2A** fix `RefSelect`, readable bindings/option source, rebuild AHR forms; 2B seed rewrite only | **2A** | Root cause of empty dropdowns and opaque builder is UI-side; fixing only forms leaves the next author with the same traps. |
| 3. Backfill mechanism | **3A** idempotent backend maintenance act with dry-run + explicit id mapping; 3B admin wizard | **3A** | Matches existing `backfillCityZones`, testable in Deno, callable through the proxy with Ghost token, shows dry-run diff/summary; a wizard is overkill for one deployment. |
| 4. Review warnings | **4a+4b** reject flow + office/sketch + form-answer editing; 4a only; 4a+4b+4c; 4a then reassess | **4a+4b** | Removes the workflow/feature gaps; 4c items are larger UI data-model projects (detailed damage rows, file lifecycle, base-list toggle) left for later. |

## 7. Detailed design

### 7.1 Foundation: model changes and shared rules

#### 7.1.1 `road` (`back/models/road.ts`)
- Add relation `city: { schemaName: "city", type: "single", optional: true, excludes: area_excludes, relatedRelations: {} }` (mirror `province`; reverse `roads` on province already exists; no city reverse needed).

#### 7.1.2 `organization` (`back/models/organization.ts`)
- Add relations `province` and `city` (both single, `schemaName: "province"`/`"city"`, optional, `relatedRelations: {}`).

#### 7.1.3 Geography helper (`back/src/shared/reportGeography.ts`, new)
- `assertCityInProvince(cityId, provinceId)`: loads `city` with `province`; throws `"شهر انتخاب‌شده متعلق به این استان نیست"` on mismatch (or returns resolved province).
- `resolveReportGeography({ roadId, organizationId, provinceId, cityId })`:
  1. If `roadId` missing and `organizationId` present → load org.road; use as road.
  2. If `organizationId` missing and road loaded → use org that owns the road (`organization` filtered by `road._id`).
  3. Province = explicit `provinceId` → road.province → org.province. City = explicit `cityId` → road.city → org.city. If city chosen and province missing → province from city.province. If both present validate city∈province.
  4. Return ids `{ organizationId, roadId, provinceId, cityId }`; callers only fill missing fields and never overwrite explicit input.

#### 7.1.4 `road` acts (`back/src/road/{add,update}/`)
- `road.add.val.ts`: add `cityId: optional(objectIdValidation)`. `add.fn.ts`: validate city belongs to `provinceId` (via helper), add relation `city` (`{_ids}`; no reverse needed).
- `road.update.val.ts`: add `cityId: optional(objectIdValidation)`. `update.fn.ts`: accept `cityId` as separate relation like `provinceId`; validation:
  - If `cityId` sent: load city; if `provinceId` sent validate match, else compare with existing road.province; if existing province differs and `provinceId` not sent → reject with `"استان راه با استان شهر هم‌خوانی ندارد؛ استان را نیز تغییر دهید"`.
  - If `provinceId` changes without `cityId`: if current road.city is in a different province → reject `"شهر فعلی راه در استان جدید نیست؛ شهر جدید را انتخاب کنید"` (avoids silent orphan); front cascade clears city on province change and requires city selection.
  - `cityId` replaces relation via `addRelation({relations: city?{city:{_ids}}:{}, replace:true})`; mirror `provinceId` logic.
- `road.gets` already projects relations; no validator change unless city filter is added (not required).

#### 7.1.5 `organization` acts (`back/src/organization/{add,update}/`)
- `add.val.ts`: add `provinceId`, `cityId` optional objectId. `add.fn.ts`: validate city∈province if both; if `roadId` given and province/city missing, derive from road; add relations `province`, `city`.
- `update.val.ts`: add `provinceId`, `cityId` optional objectId. `update.fn.ts`: apply single relations via `addRelation` replace semantics like road; same city/province consistency rules; if road already attached and province/city sent, validate they match? Not required — org geography is independent once set; derive defaults from road only when missing on add/update.

#### 7.1.6 Report add attribution (`accident.add`, `incident_report.add`)
- **Reorder inside both fns**: today the filing-organization provenance block runs in section 3/5 *after* relation building and city-zone lookup, reading `relations.road._ids` and calling `resolveFilingOrgId(user, roadId)`. Move that provenance resolution up into the relation-extraction step (compute `filingOrgId` once, before geography), then:
  1. Extract explicit relation ids as today, including client-sent `organizationId`/`provinceId`/`cityId` only where the validators already allow them. For Patrol, org scope is still enforced by `resolveFilingOrgId` (client cannot pick another org; `relations.organization` is set only from `filingOrgId` as today). For office roles, an explicit `organizationId` remains allowed where already present.
  2. Call `resolveReportGeography({ roadId, organizationId: explicitOrg ?? filingOrgId, provinceId, cityId })`. Do **not** call `resolveFilingOrgId` a second time.
  3. Fill missing relation slots (`organization` from `filingOrgId` when app-submitted or explicit when allowed; `road`, `province`, `city`) from the resolved ids, preserving today's "unresolvable organization is not an error" behavior.
  4. City-zone resolution (currently section 3a in accident / 4c in incident) runs afterwards using the resolved `cityId`; point-based lookup as today.
- Add optional `provinceId` validation to report add validators if absent, plus optional `cityId`; both office-entered. Do not accept `organizationId` from Patrol (existing rule unchanged).
- Backfill (7.4) must use the same ordering logic (`resolveReportGeography` with defaults), so tests cover both add paths and the backfill helper.

#### 7.1.7 Review fields/statuses on both report models
`back/models/accident.ts` and `back/models/incident_report.ts`:
- `review_status` enums: add `"rejected"` (both).
- review action arrays: add `"rejected"`, `"restored"` (both, so history validation accepts them).
- Add pure optional fields:
  - `review_reject_reason: optional(enums(["duplicate", "invalid", "out_of_scope", "other"]))`
  - `review_duplicate_report_id: optional(string())` (the other case's human `report_id`, e.g. `REP-2026-…`, not an ObjectId relation)
  - `office_notes: optional(string())` (both models)
  - accident only: `sketch_series: optional(string())`, `sketch_serial: optional(string())` (digit-only strings, leading zeros preserved; distinct from existing numeric `seri`/`serial` report numbering).
  - Reuse existing `review_reason` as the free-text reject/return note.
- Accident form parity (accident only):
  - `form_definition_id: optional(objectIdValidation)` (raw id like incident_report; optional because legacy/builtin reports have none)
  - `form_title: optional(string())`, `form_icon: optional(string())`, `form_version: optional(number())`
  - `form_answers: optional(object({}))`
- `back/src/accident/accidentSetSchema.ts`: verify `dynamic_answers` is already included; add `form_answers` only if set schemas should accept it from clients (yes: add `form_answers`, `form_definition_id`, `form_version` to `accident.add` validator explicitly in `add.val.ts`, not as general pure set; `form_title`/`form_icon` are server-owned).
- `accident.add` (`add.val.ts` + `add.fn.ts`):
  - validator adds `form_definition_id: optional(objectIdValidation)`, `form_version: optional(number())`, `form_answers: optional(object({}))` (and keeps `dynamic_answers`).
  - fn: if `form_definition_id` present → resolve active `form_definition` with `_id`, `form_kind: "accident"`, and filing org (same rule as `incident_report.add`); throw `"فرم فعال یافت نشد"` / `"این فرم برای گزارش تصادف نیست"` otherwise; set `form_definition_id`, `form_title = definition.name`, `form_icon`, `form_version` (client value or definition.version) server-side; `delete` client-supplied title/icon. If absent → allow (legacy/builtin flow).
- `incident_report` stays `form_definition_id` mandatory as today.

### 7.2 (1A) Province/city UI

- `front/src/components/road/RoadForm.tsx`: add province → city cascade. Load cities with `city.gets` (`provinceIds: [province]`, `limit: 200`, `{_id,name}`) when province changes; city `RefSelect` disabled until province chosen; reset city when province changes; initial city from `road.city`; submit `cityId: city.value` (omit when none on add; on update include selected city; when province changes and no city selected block submit with inline error `"شهر راه را انتخاب کنید"`). Update `RoadForm` docs/comments and `front/src/services/road-projections.ts` `roadDetailProjection` to include `city: {_id, name}`.
- `front/src/components/org/OrganizationForm.tsx`: add province + city cascading selects (same pattern); auto-fill from selected road's province/city when present (editable until saved); submit `provinceId`/`cityId` on add and update. Update `front/src/services/org-projections.ts`.
- Components use the fixed `RefSelect` (see 7.3.1).
- Tests: `back/test/road-test.ts`, `back/test/organization-test.ts` extend for city/province relations, consistency errors, derivation from road.

### 7.3 (2A) Form builder fixes and AHR forms

#### 7.3.1 `RefSelect` (`front/src/components/atoms/RefSelect.tsx`)
- Replace `react-select/async` with plain `react-select` (`dynamic(() => import("react-select"), { ssr: false })`), keeping the exact public props (`options`, `onFilter`, `value`, `onChange`, …), controlled behavior and typing. Since every consumer already loads its list into `options` and filters client-side via `onFilter`, the async wrapper with `cacheOptions`/`defaultOptions` is the bug (it caches the first empty option list). Searchable client-side filtering replaces `loadOptions`. No `options` mutation/caching issue remains.
- Verify consumers: `OrganizationForm`, `RoadForm`, `patrol/editor/lookups.ts`, `patrol/editor/shared.tsx` type/build unchanged.

#### 7.3.2 Readable bindings and option sources
- Backend `getBindableRelations` (`back/src/form_definition/getBindableRelations/*`, `helpers.bindableRelationsFor`):
  - Relation items gain `label`: Persian model label from a shared mapping (move/add `REFERENCE_MODEL_LABELS`-equivalent for schema names in backend helpers, reusing front labels list) e.g. `{ path: "collision_type", schemaName: "collision_type", label: "نوع برخورد", multi, required }`.
  - Add `pure` list: `{ path, label }` from pure keys (label humanized from a small dictionary for common fields: `date_of_accident`, `occurred_at`, `location`, `travel_direction`, `kilometer`, `meter`, `description`, `officer_cause_description`, `is_hazard`, `needs_repair`, `follow_up_required`, `temporary_action`, …; fallback to path). This lets the builder author the `date_of_accident`-style bindings that today exist in seeds but cannot be selected in the UI.
  - Keep `get` want-marker validator; extend test expectations.
- Front `BindingEditor.tsx`:
  - Grouped select: «روابط مدل» with `${label} — ${path}` and wire-key preview (`relationSetKeyFor`), «فیلدهای ساده» with pure labels/paths, and repeatable rows keep the DTO option list (shown with row context).
  - If the node's current binding is not in the fetched list, show it as the selected option with a warning «این اتصال در مدل فعلی معتبر نیست» instead of silently rendering empty.
  - Keep wire-key hint and explanatory copy.
- Front `FieldEditor.tsx`: for option-bearing fields show an explicit «منبع گزینه‌ها» banner:
  - literal → «فهرست دستی (N گزینه)»
  - reference → «از مدل «${REFERENCE_MODEL_LABELS[model] ?? model}» (`model`)» plus record count from `getReferenceModels()`; if count 0 keep the existing warning; show bound-field target when `node.binding` exists («پاسخ در فیلد … ذخیره می‌شود»).
- Form engine: no schema change required.

#### 7.3.3 AHR accident form rebuild (seed)
In `back/src/user/seedDemoOrganization/forms.ts` (source of truth for demo forms):
- Replace `qaAccidentSeedForm` definition with a model-backed **`ahrAccidentSeedForm`** keeping the same `name` ("گزارش تصادف آزادراه اهواز ـ بندر امام") and `form_kind: "accident"`, same page/section/nested structure as the QA form (so the officer flow does not change), with:
  - Reference option sources: `lane` → `position`; `severity` → `type`; `collision` → `collision_type`; `lighting` → `light_status`; `weather` → `air_status` (make it `multi_select`); nested `vehicleType` → `vehicle_type`; nested `damages[].equipmentType` → `equipment_damage` (unbound, stored in answers/dynamic rows with model ids).
  - Literal options kept only where no catalogue fits or is empty: `direction` (corridor-specific route labels; pure `travel_direction`), `plateType` (`plaque_type` model is empty → activation fails), `mobility`, `cargo`, driver/passenger health/gender/documents, component/action labels.
  - Bindings (top-level only): `date_of_accident` → pure `date_of_accident`; `lane` → relation `position` (single); `severity` → relation `type` (single); `collision` → relation `collision_type` (single); `lighting` → relation `light_status` (single); `weather` → relation `air_statuses` (multi); `notes` → pure `officer_cause_description`. Repeatable DTO fields stay unbound (the DTO relations expect `{_id,name}` structs; binding a raw id would fail model validation — they remain losslessly stored in `form_answers` + `dynamic_answers`).
  - Version/provenance handled by activation (`version` starts 1 on the new document; old reports keep their archived form id).
- Corrected incident form seed **`equipmentDamageSeedForm`**: `name: "فرم خرابی تجهیزات و تاسیسات راه"`, `form_kind: "incident_report"`, replacing the malformed draft:
  - Pages: location/occurrence (location question, occurred_at date/datetime bound pure `occurred_at`, direction literal bound? `travel_direction` pure optional), damage (multiselect `equipment_damages` reference `equipment_damage` bound relation `equipment_damages` multi; `road_defects` reference `road_defect` bound `road_defects` multi; `road_surface_conditions` reference `road_surface_condition` bound multi; `position` reference bound `position` single; `light_status` reference bound `light_status`; `road_situation` reference bound `road_situation`; `shoulder_status` reference bound `shoulder_status`; `air_statuses` reference multi bound `air_statuses` multi; `incident_severity` reference `incident_severity` bound single), report (description textarea bound pure `description`, booleans `is_hazard`, `needs_repair`, `follow_up_required`, `temporary_action` bound pure), attachments/file optional unbound.
  - All activatable per `checkBindings` and non-empty reference models.

#### 7.3.4 Upgrade mechanism in the seed
- `seedDemoOrganization` set accepts `{ upgradeForms?: boolean }` (default `false`); validator adds optional boolean; fn passes it to `activateDemoForms`.
- Archive mechanics (checked against existing acts): the registered `archive` act refuses non-active rows (`"فقط فرم فعال را می‌توان غیرفعال کرد"`) and refuses archiving the last active accident form. Therefore:
  - **Draft/returned/other non-active rows** (e.g. the malformed equipment draft): mark archived directly with `form_definition.findOneAndUpdate({ _id }, { $set: { status: "archived", updatedAt } })` inside the seed (seed already writes models directly; no archive act involved). Never delete.
  - **Active rows**: use the registered `archive` act for incident forms (multiple active allowed, no guard). For accident forms, do **not** pre-archive: insert the new draft first, then `activate` it — `activate` archives the previously active accident form atomically (`activate.fn.ts` lines 103–137). If the previously active row is the *only* active accident form, `archive` would refuse it, confirming activation order matters.
  - If activation fails after creating the draft, the new draft remains non-active (safe) and the old active form remains active; rerun `upgradeForms` to recover (idempotency: an existing matching draft is reused for activation rather than duplicated).
- `activateDemoForms` behavior per `demoSeedForms()` entry (key: organization + form_kind + name):
  1. Load all matching rows (any status), ordered: active first, otherwise newest. If none → insert draft + activate (as today).
  2. Compare the live `definition` with the code definition using a deterministic deep-equal (JSON with sorted object keys or recursive equality).
  3. If equal: activate only if not active (as today), return `activated` as today.
  4. If different and `upgradeForms` is false: do not modify or activate; return the row with `activated: false`, `upgraded: false`, `drift: true` (new optional response fields; old behavior for unchanged forms/tests preserved).
  5. If different and `upgradeForms` is true:
     - Apply archive mechanics as above: non-active duplicates (malformed draft) are marked archived directly; active incident rows are archived via the registered `archive` act; an active accident row is left to be archived by the new form's `activate` call (order: insert draft → activate).
     - Insert a fresh draft with the new definition and activate it via the registered `activate` act (new `_id`, new version); if a matching non-archived draft for the same (org, kind, name) with the new definition already exists from a failed earlier attempt, reuse it. Never mutate an old definition in place so existing reports keep rendering against their archived definition.
     - Return `upgraded: true`, new `_id`, `activated: true`, status/version.
- Seed also ensures demo road/org geography (idempotent, no flag):
  - `org.ts` helper `resolveDemoGeography()` looks up province «خوزستان» and city «اهواز» (by name; throw a clear seed error if `seedShared` has not created them) and returns ids.
  - `ensureDemoRoad` sets `province` + `city` relations when absent; `ensureDemoOrganization` sets `province` + `city` from the demo road when absent. Existing values are never overwritten.
- `demoReferenceModels()` automatically collects the new reference models; `assertDemoReferenceModelsSeeded` passes (all used models non-empty; no `plaque_type`).

### 7.4 (3A) Backfill act

#### 7.4.1 Surface
- New module `back/src/incident_report/oversight/backfillReportData/{mod.ts,backfillReportData.fn.ts,backfillReportData.val.ts}`, registered in the incident_report acts (schema `"incident_report"`, actName `"backfillReportData"`), `preAct: [setTokens, setUser, grantAccess({levels: ["Manager", "Ghost"]})]`.
- `set`: `{ dryRun?: boolean, limit?: number, reportIds?: ObjectId[], defaultOrganizationId?: ObjectId, defaultRoadId?: ObjectId }`.
- `get`: ad-hoc optional summary shape (follow `cleanupDemoSeed` property style so `get: {}` is valid), not a model projection.
- Summary: `{ dryRun, scanned, changed, skipped, errors: [{target,id,error}] (cap 20), unresolvedGeography: [{target,id,missing:[...]}] (cap 50), unmatchedValues: {type/collision/light/air/position/weather: {value:count}}, perField: {organization,road,province,city,type,collision_type,light_status,air_statuses,position,lane,travel_direction,officer_cause_description,date_time,form_provenance,form_answers} }`.
- Processes both `accident` and `incident_report`, paginated by `_id` ascending (batch 100, optional limit default all), each doc independently; errors recorded per row, no transaction. Writes bump `updatedAt`; `dryRun` performs reads/mapping only.

#### 7.4.2 Mapping tables (explicit, in `back/src/shared/reportBackfillMapping.ts`)
Resolution order for an answer: `answer_id(s)` (reference ids) → normalized `answer_name(s)`/`value` against a dictionary that includes both Persian labels and QA slugs. Normalization: trim, collapse whitespace, Arabic ي/ك → ی/ک, strip ZWNJ variants when comparing as fallback; lookup by exact normalized string.

- **type** (`severity`): `فوتی در صحنه`/`fatal` → `6b099b4f63b0b6afe50a60d2` (فوتی); `جرحی`/`injury` → `6b099b4b63b0b6afe50a6089`; `خسارتی`/`property` → `6b099b4b63b0b6afe50a6080`.
- **collision_type** (`collision`): direct names → ids; notable variants/slugs:
  - `خروج از جاده`/`off_road` → `6b099b9663b0b6afe50a64aa` (clean record; never the mojibake duplicate `6b2ee547e573402b375a725a`)
  - `واژگونی و سقوط`/`rollover` → `6b099b5263b0b6afe50a60fd`
  - `برخورد با وسیله نقلیه`/`vehicle_vehicle` → `6b099b4b63b0b6afe50a6082`
  - `برخورد با شیء ثابت`/`vehicle_fixed_object` → `6b099b4d63b0b6afe50a60b0`
  - `برخورد با وسیله پارک‌شده`/`برخورد با وسیله پارک شده` → `6b099bbe63b0b6afe50a66a4`
  - `برخورد با موتورسیکلت` → `6b099b4c63b0b6afe50a6096`
  - `برخورد با عابر پیاده`/`vehicle_pedestrian` → `6b099b4f63b0b6afe50a60c0`
  - `چندبرخوردی` → `6b099b5263b0b6afe50a6118`; `نامشخص` → `6b099b7163b0b6afe50a62c4`; all remaining exact catalogue names resolve by name map (loaded by id from the documented catalogue list at implementation time and asserted in tests).
- **light_status** (`lighting`): `روز`/`day` → `…6081`; `شب با روشنایی`/`lit_night` → `شب با نور کافی` `…6087`; `شب بدون روشنایی`/`unlit_night` → `شب` `6b099f2763b0b6afe50a90f9`; `غروب` → `…60f6`; `طلوع` → `…60cc`; `نامشخص` → `…62c3`.
- **air_statuses** (`weather`, single answer → one-element array): `صاف`/`clear` → `6b099b4b63b0b6afe50a6084`; `ابری`/`cloudy` → `…608c`; `بارانی` → `6b099b4f63b0b6afe50a60da`; `طوفانی`/`طوفان شن` → `6b099b5963b0b6afe50a616b`; `مه الود`/`مه‌آلود`/`fog` → `6b099b6663b0b6afe50a6224`; `برفی` → `6b099bb863b0b6afe50a6654`; `غبار الود` → `6b099d3f63b0b6afe50a795b`; `تگرگ` → `6b09a35163b0b6afe50ac3e7`; `نامشخص` → `6b099b7163b0b6afe50a62c6`.
- **position** (`lane`, accident + incident_report): `شانه راست`/`right_shoulder` → `6ac39b9112beab6153552f32`; `شانه چپ / میانی`/`شانه چپ` → `6ac39b9112beab6153552f33`; `خط ۱`/`lane_1` → `6ac39b9112beab6153552f30`; `خط ۲`/`lane_2` → `6ac39b9112beab6153552f31`. For accidents set `position` and (only if empty) mirror to legacy `lane` relation so both old and new chart/UI paths agree.
- **travel_direction** (`direction`, pure text, only when empty): `اهواز به بندر امام`/`outbound` → `"اهواز به بندر امام"`; `بندر امام به اهواز`/`inbound` → `"بندر امام به اهواز"`; `mahshahr_to_bandar_imam` → `"ماهشهر به بندر امام"`; `bandar_imam_to_mahshahr` → `"بندر امام به ماهشهر"`. If the pure field already has text (old rows have `"اهواز - بندر امام"` etc.) keep it.
- **officer_cause_description** (pure, only when empty): first non-empty of `notes`, `finalNotes` (trimmed) when the shape looks like a cause/description; this is a call — raw notes also remain in `dynamic_answers`.
- **incident_report** equivalents: same dictionaries applied where a relation exists (`position`, `light_status`, `road_surface_conditions`? weather→`air_statuses`, etc.); `description` pure from `description`/`notes` when empty; `incident_severity` from `severity` only when severity text matches incident_severity labels (کم/متوسط/زیاد/بحرانی) — legacy accident severity words are skipped (unmatched logged).

#### 7.4.3 Per-report algorithm
1. **Geography/organization/road**: `resolveReportGeography` with `defaultOrganizationId`/`defaultRoadId`; add missing relations (`organization`, `road`, `province`, `city`) via `addRelation` (single, no replace); fill pure? none (these are relations). If any of org/road/province/city still missing → add doc id to `unresolvedGeography` and still apply the rest.
   - For the 16 org-less/road-less reports, deployment passes `defaultOrganizationId = AHR org id`; the org has a road, so road/province/city resolve from it. For the 12 road-less with org, resolve from `org.road`. Never overwrite existing links.
2. **Typed fields from `dynamic_answers`**: build `latestByQuestionKey` (last row wins; also read `answer_ids`). For each target field, if the report field is empty (relation subdoc absent/null, pure null/empty/empty array):
   - map answer value through tables (ids as strings), set pure via `$set` and relations via `addRelation` (multi uses array; single uses one).
   - increment `perField`; record unmapped strings in `unmatchedValues`.
3. **Date/time recombination**: for accident `date_of_accident`, incident_report `occurred_at`: if existing date is valid and its UTC time-of-day is exactly `00:00:00.000`, and `time_of_accident` matches `^([01]\d|2[0-3]):[0-5]\d$` → construct calendar date (UTC date components of stored value) at Asia/Tehran (+03:30, no DST) and store the resulting UTC instant. If stored time is non-midnight, leave it. This preserves the visible Persian date while restoring the time (assumption documented: stored date-only values represent local calendar dates; existing UI renders them as dates).
4. **Form provenance (accident)**: if `form_definition_id` missing and `dynamic_answers` has rows → resolve the AHR/org form in effect: find `form_definition` where org = report org, `form_kind: "accident"`, prefer `status: "active"`, else newest non-archived/archived; set `form_definition_id`, `form_title`, `form_icon`, `form_version` snapshots. Do not touch `incident_report`.
5. **Form answers (accident + missing incident_report)**: if `form_answers` empty and provenance definition exists and `dynamic_answers` non-empty → `rebuildAnswers(definition, dynamic_answers)` (new shared-engine helper: walks definition fields' instance paths, matches `question_key`, builds nested objects/arrays; reference/choice answers prefer ids; string values otherwise; skips `file` fields and unknown keys without error) → set `form_answers`. Raw `dynamic_answers` is left unchanged (lossless; unknown legacy keys remain visible in the raw section).
6. `$set` pure fields + `updatedAt` once per changed doc; call `addRelation` only for missing relations; count `changed`.

#### 7.4.4 Shared engine helper `rebuildAnswers`
- Add `rebuildAnswers(definition, rows): AnswerTree` in `shared/form-engine/src/snapshot.ts` (or `rebuild.ts`), exported from index. It:
  - Collects definition field instance paths using `walkNodes` on an empty/seed answers tree (top-level repeatables must be instantiated per unique max index found in rows; walk with a constructed skeleton or build path set by traversing definition and parsing rows). Practical implementation: derive a `path → node` map by walking definition with a synthetic answers tree expanded to max observed repeatable indices; or parse `question_key` against definition using `resolvePath`.
  - For each row whose `question_key` matches a known field: value = `answer_ids` for reference multi, `answer_id` for reference single, `answer_names`/`answer_name` for literal multi/single, else `value`; place into tree at path (`vehicles[0].driver[0].driver_presence` → nested arrays/objects); skip file fields; skip empty.
  - Pure function, node-free, tested in `shared/form-engine/test/`.
- Also export `answerKeysForDefinition(definition)` or equivalent used by the review act to know which dynamic rows the definition owns.

### 7.5 (4a+4b) Review workflow, office/sketch, form-answer editing

#### 7.5.1 State machine (`back/src/incident_report/oversight/reviewTransition.ts`)
- Transitions: `under_review: ["return", "reject", "approve"]`, `rejected: ["restore"]`; actionStatus adds `reject: "rejected"`, `restore: "under_review"`; extend `ReviewModel`/current union with `"rejected"`.
- `batchRefusal` / action input:
  - `reviewReport` and `reviewReports` set validators gain optional `rejectCode: enums(["duplicate","invalid","out_of_scope","other"])` and `duplicateReportId: optional(string())` (both accident and incident_report acts; shared batch validator too).
  - `action === "reject"` requires a valid `rejectCode`; `other` requires trimmed `reason` note (`"برای رد با دلیل «سایر»، ثبت توضیح الزامی است"`); `duplicate` requires non-empty `duplicateReportId` and that another report with that `report_id` exists inside the same review scope (`"شماره پرونده مرجع یافت نشد"`, cannot equal self); other codes allow optional note. Existing `return` keeps requiring reason.
  - `restore` requires no reason; optional note recorded in history if given.
- Update payload:
  - reject: `review_status:"rejected"`, `reviewed_at`, `review_reject_reason: code`, `review_reason: note?.trim()`, `review_duplicate_report_id: duplicateReportId?.trim()` (for duplicate only), history `{action:"rejected", reason: note or label}`.
  - restore: `review_status:"under_review"`, `reviewed_at`, unset `review_reject_reason`, `review_duplicate_report_id`, `review_reason`; history `{action:"restored", reason: note}`.
  - approve/complete/return/start_review: ensure reject fields unset (except return sets `review_reason`).
- **Completion guard (4b)**: in `applyReviewTransition`, when `action === "complete"` and target source is `accident`, require `sketch_series` and `sketch_serial` present, digits-only (ASCII; convert Persian/Arabic digits server-side helper `toAsciiDigits`, store canonical), else return refusal `"برای تکمیل گزارش، شماره سری و سریال کروکی الزامی است"`. Row-level refusal for batch too. Incident reports are not gated.
- Review history enum additions (`rejected`, `restored`) validate; admin history labels add «رد گزارش» / «بازگردانی گزارش».

#### 7.5.2 Review edit policy (`back/src/shared/reviewEditPolicy.ts` + front mirror `front/src/utils/review-edit.ts`)
- Office keys:
  - accident: `office: ["attachmentsIds", "office_notes", "sketch_series", "sketch_serial"]`
  - incident_report: `office: ["attachmentsIds", "office_notes"]`
- `reviewOfficeEditable(status)`: `under_review | approved` (unchanged); `reviewFieldEditable`: `under_review` (unchanged); rejected/returned/completed stay locked.
- `reviewFormAnswersEditable(status)`: `under_review`.
- `reviewPatchValueError`: `sketch_series`/`sketch_serial` must be string of digits after normalizing Persian/Arabic digits (or empty→null to clear); length 1..30; `office_notes` string. Normalization helper lives in shared backend util and is mirrored in front (display/input).
- `reviewUpdate.val.ts` (accident): allow `office_notes`, `sketch_series`, `sketch_serial` in the `PURE_KEYS` allowed struct (nullable optional as today); incident_report adds `office_notes`. Front `buildReviewPatch` sends office fields in office patch group, and dirty detection includes them.
- Front `review-edit.ts` exposes `canEditOffice` etc. (already) and adds `reviewFormAnswersEditable`; `decisionBlockedByDirty` unchanged.

#### 7.5.3 New act: `reviewUpdateFormAnswers`
- New acts on both schemas: `accident.reviewUpdateFormAnswers`, `incident_report.reviewUpdateFormAnswers` (modules under each `reviewUpdateFormAnswers/`), same preAct/auth gate as `reviewUpdate` (read `reviewUpdate/mod.ts` and reuse its grant levels/scoping).
- Validator: `set: { _id: objectIdValidation, expectedUpdatedAt: coerce(date,string→Date), answers: object({}) }`; `get: selectStruct(source, 1)`.
- fn:
  1. `isReviewEditorLevel` check; scope via `reviewScopeFor`; not archived (`isReportArchived`); optimistic `expectedUpdatedAt` lock identical STALE messages.
  2. Require `reviewFormAnswersEditable(status)` (only `under_review`) else `FIELD_LOCK_MESSAGE`.
  3. Load report `form_definition_id` (error `"این گزارش به فرمی متصل نیست"` if absent — data state, not an unsupported-feature note). Load definition by id (raw `form_definition.findOne`, no status filter; ensure definition organization matches report/filer scope; error `"فرم این گزارش یافت نشد"`).
  4. `validateForm(definition, answers)`; if errors → throw with first error(s) in Persian (`"پاسخ‌های فرم معتبر نیستند: …"`).
  5. `buildBindings(definition, answers)` → flat patch; split relations via `splitReviewRelations`; verify every resulting key is allowed by `reviewEditPolicy` for the source (`reviewEditRefusal` with fields keys; only pure/relation keys; if a binding targets a non-editable/server-owned key → throw `"این فیلد در ویرایش بررسی قابل تغییر نیست"`).
  6. Merge answers: `form_answers = answers` (assume editor sends full tree). Dynamic rows: preserve existing rows whose `question_key` is not a field instance path in the definition; drop owned paths and append `buildDynamicAnswers(definition, answers)`.
  7. `$set` pure fields + `form_answers` + `dynamic_answers` + `updatedAt`; apply relation bindings via `applyRelation` (shared helper extracted from `reviewUpdate.fn.ts` to apply single/multi relations replace semantics).
  8. Return updated document via `get`.
- Front actions: `front/src/app/actions/accident/reviewUpdateFormAnswers.ts`, `incident_report/reviewUpdateFormAnswers.ts`, typed against regenerated declarations.

#### 7.5.4 Frontend review UI
- Types/status (`front/src/types/patrol.ts`, `front/src/utils/patrol-status.ts`):
  - `ReviewStatus` adds `"rejected"`; `ReviewAction` adds `"reject" | "restore"`.
  - `reviewStatusMeta.rejected = { label: "ردشده", className: rose/danger }`.
  - `availableReviewActions`: `under_review → ["return", "reject", "approve"]`; `rejected → ["restore"]`; others unchanged.
  - `reviewActionLabels`: `reject: "رد گزارش"`, `restore: "بازگردانی گزارش"`.
  - Audit any exhaustive switches/maps over `ReviewStatus`/`ReviewAction` in front and admin utils; compile + grep for `approved`/`completed` unions.
- `ReviewActions.tsx`:
  - Render reject button; opens a reject modal (mirrors return modal) with: reason select (4 options with Persian labels: گزارش تکراری، گزارش نامعتبر، خارج از محدوده مسئولیت، سایر), note textarea (required when سایر, optional otherwise), duplicate report id input (shown/required when تکراری, placeholder `REP-1404-000123`). Calls existing `reviewReport`/`reviewIncidentReport` with `{reportId, action:"reject", rejectCode, duplicateReportId?, reason: note}`.
  - Render restore button for `rejected` (calls action `"restore"`, refreshes); no reject/approve/return.
  - Remove the reject-unsupported `UnavailableNote`.
  - For accident `approved`: replace sketch `UnavailableNote` with a `Notice` (amber) «برای تکمیل گزارش، شماره سری و سریال کروکی را در بخش دفتر وارد کنید.» when either sketch field is empty; disable complete? Better keep server enforcement + disable button with notice (front checks digits via helper). `report` prop gains optional `sketch_series`/`sketch_serial`.
- `OfficeEditor` (new component or section in `ReviewCaseEditor`/`BasicFieldsEditor`): shows «دفتر و کروکی» block: `office_notes` textarea (both sources, label «توضیحات تکمیلی کارشناس»); for accident `sketch_series` («سری کروکی») and `sketch_serial` («سریال کروکی») text inputs dir=ltr digit-normalizing, leading zeros preserved. Editable when `canEditOffice`; read-only labels otherwise. Saved through existing patch/diff/save flow (`buildReviewPatch` office group). Remove the two `UnavailableNote`s in `BasicFieldsEditor.tsx` (lines ~102–109: form answers/type change and office notes); keep type change non-goal note? The note says «تغییر نوع گزارش و ویرایش پاسخ‌های فرم…» — split: form answers now editable; type change remains unsupported (not a listed warning but keep a short note «تغییر نوع گزارش پشتیبانی نمی‌شود.» or include under remaining limitation; document).
- Form answers editing:
  - Extract interactive renderer from `LivePreview.tsx` into reusable `front/src/components/org/forms/FormRenderer.tsx` (`definition`, `answers`, `onChange`, `referenceOptions?`, disabled?, page navigation); `LivePreview` becomes a thin wrapper; renderer supports reference fields using server options (currently preview has literal options only; reference shows labels from provided `options[model]`).
  - New `front/src/components/patrol/editor/FormAnswersEditor.tsx`: props report/source/orgId/canEdit/onSaved/onDirtyChange. If no `form_definition_id` → neutral note «این گزارش از طریق فرم ثبت نشده است.»; if definition fetch (`getForPatrol` with `{formKind, orgId: orgId ?? report.organization?._id, definitionId}`) fails → neutral data note. Otherwise load definition + `options`; initialize answers from `report.form_answers ?? {}` (or reconstructed; if empty and report legacy, empty tree); render `FormRenderer`; read-only when `!canEdit` (status not under_review); show errors from `validateForm`; a «ذخیره پاسخ‌های فرم» action or integrate into editor Save.
  - `ReviewCaseEditor.tsx` integration: track `answersDirty`; expose combined dirty to ReviewActions (`dirty` includes answers dirty); `saveFirst` saves answers first (calling `reviewUpdateFormAnswers` with current `baseline.updatedAt`), updates baseline with returned doc (new `updatedAt`, bound typed fields, form_answers, dynamic_answers) then saves field patch with the fresh `updatedAt`; refresh detail after save. If only answers dirty, skip field patch. After save, keep user on page with updated baseline.
  - Updates to `ReportDetail`/projections: `form_answers`/`form_definition_id` fields exist on both types now; `FormAnswersSection` stays for read-only display; editor section added near BasicFieldsEditor.
- Admin rejected restore:
  - `AdminCasesTab.tsx`: remove rejected-restore `UnavailableNote`; for rows with `review_status === "rejected"` show «بازگردانی» action calling `reviewReport`/`reviewIncidentReport` `{action:"restore"}` then refresh.
  - `CaseAdminModal.tsx`: remove rejected-restore `UnavailableNote`; for rejected case show restore button (same act) alongside existing archive/renumber sections; success toast/refresh.
  - Admin audit/history (`back/.../admin/store.ts`, front review-admin history labels) include rejected/restored actions and new fields in projections.
- Front projections/services: `front/src/services/report-sources.ts`, `getReportDetail` actions/fields, `report-detail.ts` types, `report-admin` projections add `office_notes`, `sketch_series`, `sketch_serial`, `review_reject_reason`, `review_duplicate_report_id`, `form_definition_id`, `form_title`, `form_icon`, `form_version`, `form_answers`.

#### 7.5.5 Mobile mapper changes
- `mobile/src/domain/accident-mapper.ts` `buildAccidentAddSet`: forward `form_definition_id` (only when present and not the synthetic default id), `form_answers`, `form_version` (and existing `dynamic_answers`), mirroring the incident-report builder. Update the copyright/comment in `mobile/src/domain/form-submission.ts` (no longer "deliberately NOT sent") and tests (`form-submission.test.ts`, add mapper test for form fields). Default bundled form still writes no form id (already handled in `mobile/src/app/incident/form.tsx`).
- No mobile UI changes; rebuilt reference form works via `getForPatrol` options cached by `offline-forms`.

### 7.6 Cross-cutting
- Regenerate `back/declarations/selectInp.ts` (boot server / typegen) and copy to `front/src/types/declarations/selectInp.ts`; mobile type-checks against backend copy.
- Backend `incident_report` oversight filters use `incident_report_review_status_emums`, so adding `"rejected"` automatically widens `reviewStatus` filters/scope validators; audit any hardcoded status arrays in oversight stats/analysis/store/labels (backend + front) and status-count maps; update tests.
- `getReportDetail` acts / projections include new fields; `incident_report.getOversightList` status labels in front include rejected.

## 8. Rollout and data migration (production)

Order matters so legacy reports are bound to the form that produced them before that form is archived:

1. Commit/push, deploy backend on VPS (`git pull`, restart `nejat-bc` via pm2), rebuild frontend.
2. Take a `mongodump` backup of `accidents`, `incident_reports`, `roads`, `organizations`, `form_definitions` (safety; commands in runbook/plan).
3. Run seed organization update (Ghost) to ensure AHR road/org province/city (idempotent part) — call `user.seedDemoOrganization` with `{ upgradeForms: false }` (or directly the ensure step) so AHR road/org get خوزستان/اهواز.
4. Call `incident_report.backfillReportData` with `dryRun: true`, `defaultOrganizationId: <AHR org id>` (plus optionally `defaultRoadId`), inspect summary: expected ~88 scanned, geography resolved to 88/88 province+city, mapping counts, unmatched values list.
5. Call again with `dryRun: false`; re-run dry-run to confirm `changed: 0` (idempotency). Expected typed backfill from current dump: type/collision/lighting/weather/position for the 68 reports with dynamic answers (some values like `hasDamage` etc. stay unbound); 20 reports without dynamic answers only get geography/org/road.
6. Call `user.seedDemoOrganization` with `{ upgradeForms: true }` (Ghost): archives the QA accident form + malformed equipment draft, creates and activates the new reference-based accident form and corrected equipment-damage incident form; AHR road/org geo already ensured. Verify forms list (one active accident form; incident forms all active/correct).
7. Smoke checks on live: report detail shows new fields (office/sketch/reject areas, form answers editor), list/oversight filters include rejected, submitted test report via API/mobile maps typed relations, completion of an approved accident blocked until sketch fields filled.
8. Rollback: backend/front reverting is a redeploy; data changes are additive except archived form status/draft archive and relation fills — restore from mongodump if needed. No existing field is overwritten except date/time recomposition (documented) and new fields.

## 9. Test plan

Deno backend tests (`back/test/`, `patrol_ops_env.ts` first import; new tests use own env if needed):
- `road-test.ts`: add/update with `cityId`; city-province mismatch; province change with stale city; clearing semantics unchanged.
- `organization-test.ts`: add/update province/city; derivation from road; consistency errors.
- New `report-geography-test.ts`: `accident.add`/`incident_report.add` derive missing province/city/road from road→org and fill city from road; explicit values win; patrol org scope preserved.
- `form-definition-test.ts` / `form-definition-schema-test.ts`: `getBindableRelations` includes labels + pure list; `checkBindings` still passes new seed definitions.
- New `seed-forms-upgrade-test.ts` (extend `seed-demo-organization-test.ts`): new AHR accident form definition validates/binds and activates; new equipment form replaces malformed draft only with `upgradeForms: true`; upgrade archives old and creates a new active id; `upgradeForms: false` leaves drifted rows untouched (drift flag); repeat run idempotent (no new docs, versions stable); old reports retain old form_definition_id; demo road/org province/city filled idempotently.
- New `report-backfill-test.ts`: pure mapping tables (ids, slugs, Persian labels, normalization, duplicates choose clean id); `dryRun` no writes; apply fills org/road/province/city from defaults/road/org without overwriting; typed relations + lane mirror; date+time Tehran recombination; form provenance snapshot; `rebuildAnswers` result; raw dynamic_answers preserved; second run `changed: 0`; unmapped values reported.
- `review-edit-policy-test.ts` / `review-edit-test.ts`: office keys editable until completed; sketch digit validation/normalization; form-answer edit policy under_review only; rejected/returned locked.
- New `review-reject-test.ts`: single + batch reject with each code, validation rules (other note, duplicate reference exists/self/not found), reject sets fields + history; restore clears fields + under_review + history; completion blocked without sketch series/serial on accident, allowed with Persian digits converted; incident_report completion not gated; oversight `reviewStatus` filter accepts `rejected`.
- New `review-form-answers-test.ts` (accident + incident_report): saves answers, validates form, writes bound pure/relation fields, preserves unknown legacy dynamic rows, rejects non-editable target keys, enforces status + optimistic lock; accident add stores form provenance/answers and rejects inactive/wrong-kind form; incident_report form answer save unchanged path.
- Shared engine: `shared/form-engine/test/rebuild-answers-test.ts` (nested repeatables, reference ids, literals, unknown/file skip) and new seed-form validation tests (`seed_forms_test.ts` validating new AHR accident and equipment damage definitions with sample answers and asserting bindings output).
- Mobile: update/add tests in `mobile/src/domain/incident-report-mapper.test.ts` and form-submission tests for accident form fields forwarding and default-id omission.

Front/mobile static checks: `deno check mod.ts` in `back/`, `deno fmt --check`, `pnpm exec tsc --noEmit` + lint/build in `front/` and `mobile/` (actual scripts per `package.json`).

## 10. Remaining calls made by the builder (to check while reading)

- `inner light` mapping: «شب بدون روشنایی»/`unlit_night` → `شب` (plain night option), not `شب با نور ناکافی`; QA `lit_night` → `شب با نور کافی`.
- `شانه چپ / میانی` (legacy value) → `شانه چپ` position, not `رفوژ میانه رو`.
- Position is written to `position` and mirrored into legacy `lane` only when empty on accidents.
- `officer_cause_description` backfilled from `notes`/`finalNotes` only when empty (raw snapshot stays in `dynamic_answers`).
- Date/time composition assumes date-only stored values are local (Asia/Tehran, +03:30, no DST) calendar dates.
- Accident form provenance/answers attached only when `dynamic_answers` exists; the 20 reports with no dynamic answers get geography/org/road only and show a neutral data note in the form-answers editor.
- New accident form keeps `direction` (corridor routes) and `plateType` (empty `plaque_type` model) as literal options; nested DTO fields stay unbound and are stored in `form_answers`/`dynamic_answers` (all other top-level fields use reference models/bindings listed above).
- Reject codes are stored as `review_reject_reason` with enum codes `duplicate|invalid|out_of_scope|other`; duplicate reference is a human `report_id` string in `review_duplicate_report_id`; free-text note lives in existing `review_reason`.
- `restore` goes back to `under_review` (not `submitted`) and clears reject fields; history records `restored`.
- Accident `form_definition_id` is optional (legacy/builtin flow can file without one); only when provided is active-form validation enforced.
- `seedDemoOrganization` default behavior keeps the existing no-overwrite contract; operator/demos run with `upgradeForms: true`.
- In the review form-answers editor, `file`-type questions render read-only (existing attachment ids preserved; uploads still happen in the main Attachments section) so the editor needs no uploader; `FormRenderer` shows the attachment count/labels.
- Batch `reviewReports`/`reviewIncidentReports` keep their per-row success/error contract; reject/restore/edit refusals are reported per row (no all-or-nothing change).
- Remaining 4c `UnavailableNote`s are intentionally left in place.
