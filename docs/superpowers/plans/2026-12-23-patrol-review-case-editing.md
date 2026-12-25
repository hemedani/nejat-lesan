# Patrol Review Case Editing (Phase 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a reviewer edit the existing stored fields of an `accident` or `incident_report` safely inside the review console: field/office locks, optimistic conflict guard, plate editor, attachment add/unlink, compare/save diff and saved-version print/JSON export.

**Architecture:** Two focused server acts (`accident.reviewUpdate`, `incident_report.reviewUpdate`) apply patch updates over existing fields using one shared pure lock/value policy and one shared relation splitter. The React console wraps `ReportDetail` in `ReviewCaseEditor`, which owns baseline/draft state and swaps read-only sections for edit-capable variants while keeping every spec-unsupported control as an explicit unavailable notice.

**Tech Stack:** Deno + Lesan + MongoDB acts, Next.js 15 App Router client components, TypeScript, shared `@forms` helpers, existing `RefSelect`/`MyInput`/`Button` primitives.

**Spec:** `docs/superpowers/specs/2026-12-23-patrol-review-case-editing-design.md` (implements `qa_docs/patrol_dashboard/Nejat_Freeway_Patrol_Center/Nejat_Freeway_Patrol_Center_SPEC.md`, FR-007–014, FR-016, FR-018, FR-022 and the BR/VR references listed there).

## Global Constraints

- Do **not** change any file under `back/models/`. Model-limited spec items stay explicit unavailable notices.
- Do not add npm or Deno dependencies. No ZIP export.
- Every user-facing string is Persian/RTL. Throw Persian backend errors; frontend errors go through `getPatrolErrorMessage` and `unwrapApiResponse`.
- Do not repurpose `serial`, `seri`, `form_definition_id`, `form_answers` or `dynamic_answers`.
- Backend formatting follows `back/deno.json`: tabs, 80 columns, 4-space indent width.
- New acts with coerced date inputs use `validationRunType: "create"` (matching existing `update` acts).
- Never hand-build panel URLs in components; use existing route builders.
- Do not commit unless the user explicitly asks. The plan has no commit steps.
- Regenerate `back/declarations/selectInp.ts` and copy it to `front/src/types/declarations/selectInp.ts` after act changes.
- DB-sharing Deno tests run one file at a time.

## Review Focus

- **Stale concurrent save:** a reviewer who loaded `updatedAt = T` must not overwrite a case another reviewer saved at `T+1`; the act refuses with a refresh message and leaves stored fields untouched.
- **Wrong-state edit:** field edits must be refused outside `under_review`; attachment edits must be refused after `completed`, while `approved` still accepts attachment-only changes.
- **Plate input edge cases:** Persian/Arabic/Latin digits normalise to ASCII, leading zeros survive, type changes clear incompatible parts, and a composite plate round-trips through the existing 3-string tuple.
- **Clearing values:** clearing a scalar writes `null` in the patch and `$unset`s it; clearing a single relation writes `null` and removes the relation; clearing a multi-relation or attachments writes `[]` and replaces the relation with none.
- **Foreign attachment ids:** linking a newly uploaded file uploaded by another user is refused; already-linked files stay allowed even if their uploader is absent.

---

### Task 1: Shared review-edit policy and relation splitter (pure)

**Files:**
- Create: `back/src/shared/reviewEditPolicy.ts`
- Create: `back/src/shared/reviewRelations.ts`
- Test: `back/test/review-edit-policy-test.ts`

**Interfaces:**
- Consumes: only `@deps` (`ObjectId`) in `reviewRelations.ts`; no models.
- Produces:
  - `type ReviewEditSource = "accident" | "incident_report"`
  - `REVIEW_EDITABLE_KEYS: Record<ReviewEditSource, { field: readonly string[]; office: readonly string[] }>`
  - `isReviewEditorLevel(level?: string): boolean`
  - `reviewFieldEditable(status?: string): boolean`
  - `reviewOfficeEditable(status?: string): boolean`
  - `reviewEditRefusal(input: { source: ReviewEditSource; status?: string; keys: string[] }): string | null`
  - `reviewPatchValueError(source: ReviewEditSource, patch: Record<string, unknown>): string | null`
  - `splitReviewRelations(source: ReviewEditSource, patch: Record<string, unknown>): { doc: Record<string, unknown>; relations: Record<string, { _ids: unknown | unknown[] }> }`

**Key lists (exact):**
- `accident` field keys: `date_of_accident`, `location`, `travel_direction`, `kilometer`, `meter`, `dead_count`, `injured_count`, `has_witness`, `news_number`, `police_present`, `police_expert_name`, `police_arrival_time`, `officer_cause_description`, `incident_payload`, `vehicle_dtos`, `pedestrian_dtos`, `people_dtos`, `facility_damage_dtos`, `laneId`, `policeStationId`, `croquisTypeId`, `provinceId`, `cityId`, `roadId`, `trafficZoneId`, `cityZoneId`, `typeId`, `positionId`, `rulingTypeId`, `lightStatusId`, `collisionTypeId`, `incidentSeverityId`, `roadSituationId`, `roadRepairTypeId`, `shoulderStatusId`, `areaUsagesIds`, `airStatusesIds`, `roadDefectsIds`, `humanReasonsIds`, `vehicleReasonsIds`, `equipmentDamagesIds`, `roadSurfaceConditionsIds`.
- `accident` office keys: `attachmentsIds`.
- `incident_report` field keys: `occurred_at`, `location`, `gps_coords`, `gps_accuracy`, `travel_direction`, `kilometer`, `meter`, `description`, `is_hazard`, `needs_repair`, `follow_up_required`, `temporary_action`, `policeStationId`, `provinceId`, `cityId`, `roadId`, `trafficZoneId`, `cityZoneId`, `positionId`, `incidentSeverityId`, `lightStatusId`, `roadSituationId`, `shoulderStatusId`, `roadDefectsIds`, `equipmentDamagesIds`, `airStatusesIds`, `roadSurfaceConditionsIds`.
- `incident_report` office keys: `attachmentsIds`.

- [ ] **Step 1: Write the failing pure test**

Write `back/test/review-edit-policy-test.ts` with these cases:

```ts
import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import {
  isReviewEditorLevel,
  REVIEW_EDITABLE_KEYS,
  reviewEditRefusal,
  reviewFieldEditable,
  reviewOfficeEditable,
  reviewPatchValueError,
} from "../src/shared/reviewEditPolicy.ts";
import { splitReviewRelations } from "../src/shared/reviewRelations.ts";

Deno.test("editor levels and state locks", () => {
  assert(isReviewEditorLevel("Manager"));
  assert(isReviewEditorLevel("Ghost"));
  assert(isReviewEditorLevel("OrgHead"));
  assert(isReviewEditorLevel("UnitHead"));
  assert(!isReviewEditorLevel("Patrol"));
  assert(reviewFieldEditable("under_review"));
  assert(!reviewFieldEditable("approved"));
  assert(!reviewFieldEditable("completed"));
  assert(reviewOfficeEditable("under_review"));
  assert(reviewOfficeEditable("approved"));
  assert(!reviewOfficeEditable("completed"));
});

Deno.test("field vs office refusal", () => {
  assertEquals(
    reviewEditRefusal({ source: "accident", status: "under_review", keys: ["location"] }),
    null,
  );
  assertEquals(
    reviewEditRefusal({ source: "accident", status: "approved", keys: ["attachmentsIds"] }),
    null,
  );
  assert(
    reviewEditRefusal({ source: "accident", status: "approved", keys: ["location"] })!
      .includes("در حال بررسی"),
  );
  assert(
    reviewEditRefusal({ source: "incident_report", status: "completed", keys: ["attachmentsIds"] })!
      .includes("تکمیل"),
  );
  assertEquals(
    reviewEditRefusal({ source: "accident", status: "under_review", keys: [] }),
    "هیچ تغییری برای ذخیره وجود ندارد",
  );
  assert(
    reviewEditRefusal({ source: "accident", status: "under_review", keys: ["serial"] })!
      .includes("قابل تغییر نیست"),
  );
  assert(REVIEW_EDITABLE_KEYS.accident.field.includes("vehicle_dtos"));
  assert(REVIEW_EDITABLE_KEYS.incident_report.office.includes("attachmentsIds"));
});

Deno.test("value ranges", () => {
  assertEquals(
    reviewPatchValueError("accident", {
      location: { type: "Point", coordinates: [51.4, 35.7] },
      kilometer: 44,
      meter: 300,
    }),
    null,
  );
  assert(reviewPatchValueError("accident", {
    location: { type: "Point", coordinates: [200, 35] },
  })!);
  assert(reviewPatchValueError("accident", { kilometer: -1 })!);
  assert(reviewPatchValueError("accident", { meter: 1000 })!);
  assert(reviewPatchValueError("accident", { dead_count: -1 })!);
  assert(reviewPatchValueError("incident_report", { gps_accuracy: -1 })!);
});

Deno.test("relation split, clears and attachments", () => {
  const { doc, relations } = splitReviewRelations("accident", {
    kilometer: 44,
    attachmentsIds: [],
    roadDefectsIds: [],
    collisionTypeId: null,
  });
  assertEquals(doc, { kilometer: 44 });
  assertEquals(relations.attachments, { _ids: [] });
  assertEquals(relations.road_defects, { _ids: [] });
  assertEquals(relations.collision_type, { _ids: [] });
  assert(!("attachmentsIds" in doc));
  assert(!("roadDefectsIds" in doc));
  assert(!("collisionTypeId" in doc));
});
```

- [ ] **Step 2: Run it and verify failure**

Run: `cd back && deno test -A test/review-edit-policy-test.ts`
Expected: FAIL because `reviewEditPolicy.ts`/`reviewRelations.ts` do not exist.

- [ ] **Step 3: Implement the policy**

In `reviewEditPolicy.ts`:
- `isReviewEditorLevel`: Manager, Ghost, OrgHead, UnitHead.
- `reviewFieldEditable` = `under_review`; `reviewOfficeEditable` = `under_review` or `approved`.
- `reviewEditRefusal`: empty keys → `هیچ تغییری برای ذخیره وجود ندارد`; any key not in field or office list → `این فیلد در ویرایش بررسی قابل تغییر نیست`; field keys while `!reviewFieldEditable(status)` → `ویرایش فیلدهای گزارش فقط در وضعیت «در حال بررسی» امکان‌پذیر است`; office keys while `!reviewOfficeEditable(status)` → `ویرایش مستندات گزارش پس از تکمیل امکان‌پذیر نیست`.
- `reviewPatchValueError`: validate `location` and `gps_coords` as `Point` with finite `[lng, lat]`, `lng` −180..180, `lat` −90..90 (message `مختصات مکانی نامعتبر است`); `kilometer` finite `>= 0`; `meter` integer `0..999` (`متر باید بین ۰ تا ۹۹۹ باشد`); `gps_accuracy >= 0`; `dead_count`/`injured_count` integer `>= 0` (`تعداد فوتی و مجروح نمی‌تواند منفی باشد`).

In `reviewRelations.ts`:
- Single relation maps:
  - accident: `laneId→lane`, `policeStationId→police_station`, `croquisTypeId→croquis_type`, `provinceId→province`, `cityId→city`, `roadId→road`, `trafficZoneId→traffic_zone`, `cityZoneId→city_zone`, `typeId→type`, `positionId→position`, `rulingTypeId→ruling_type`, `lightStatusId→light_status`, `collisionTypeId→collision_type`, `incidentSeverityId→incident_severity`, `roadSituationId→road_situation`, `roadRepairTypeId→road_repair_type`, `shoulderStatusId→shoulder_status`.
  - incident_report: `policeStationId→police_station`, `provinceId→province`, `cityId→city`, `roadId→road`, `trafficZoneId→traffic_zone`, `cityZoneId→city_zone`, `positionId→position`, `incidentSeverityId→incident_severity`, `lightStatusId→light_status`, `roadSituationId→road_situation`, `shoulderStatusId→shoulder_status`.
- Multi relation maps:
  - accident: `areaUsagesIds→area_usages`, `airStatusesIds→air_statuses`, `roadDefectsIds→road_defects`, `humanReasonsIds→human_reasons`, `vehicleReasonsIds→vehicle_reasons`, `equipmentDamagesIds→equipment_damages`, `roadSurfaceConditionsIds→road_surface_conditions`, `attachmentsIds→attachments`.
  - incident_report: `roadDefectsIds→road_defects`, `equipmentDamagesIds→equipment_damages`, `airStatusesIds→air_statuses`, `roadSurfaceConditionsIds→road_surface_conditions`, `attachmentsIds→attachments`.
- `splitReviewRelations` puts non-relation keys in `doc`; single `null`/empty string → `{ _ids: [] }`; single string → `{ _ids: new ObjectId(value) }`; multi array (including `[]`) → `{ _ids: ids.map((id) => new ObjectId(id)) }`. Absent keys are skipped.

- [ ] **Step 4: Run the pure test**

Run: `cd back && deno test -A test/review-edit-policy-test.ts`
Expected: PASS (4 tests).

---

### Task 2: `accident.reviewUpdate` act and real-DB tests

**Files:**
- Create: `back/test/review_edit_env.ts`
- Create: `back/src/shared/reviewEditAttachments.ts`
- Create: `back/src/accident/reviewUpdate/reviewUpdate.val.ts`
- Create: `back/src/accident/reviewUpdate/reviewUpdate.fn.ts`
- Create: `back/src/accident/reviewUpdate/mod.ts`
- Modify: `back/src/accident/mod.ts`
- Create: `back/test/review-edit-test.ts`

**Interfaces:**
- Consumes: Task 1 policy/relation splitter; `reviewScopeFor` from `back/src/incident_report/oversight/reviewTransition.ts`; `accidentSetSchema` and `accidentRelationSetSchema`.
- Produces:
  - `accident.reviewUpdate` act: `set { _id, expectedUpdatedAt, patch }`, `get` = `selectStruct("accident", 1)`.
  - `assertReviewAttachments({ source, currentIds, nextIds, actorId }): Promise<void>` (uses `file` model; only validates ids not in `currentIds`).

- [ ] **Step 1: Add the isolated test env and failing DB test**

`back/test/review_edit_env.ts` (must be imported first by the test):

```ts
Deno.env.set("TYPE_GENERATION", "false");
Deno.env.set("PLAYGROUND", "false");
Deno.env.set("SERVER_PORT", "14097");
Deno.env.set("DB_NAME", "nejat_review_edit_test");
```

Write `back/test/review-edit-test.ts` beginning with `import "./review_edit_env.ts";`. Reuse the `callAct` shape from `back/test/oversight-review-bulk-test.ts` (token via `jwt.create`, real `preAct`, `create()` when `validationRunType === "create"`).

Seed helpers:
- `insertUser(level, roles?)` as in `oversight-review-bulk-test.ts`.
- Seed a patrol officer relation with `officer.level: "Patrol"` by inserting the officer into `user` and putting `relations: { officer: { _ids: patrolId } }` on the report.
- `seedAccident({ reviewStatus, updatedAt, attachments })` with all required accident fields: `seri: 1`, `serial`, `location` Point `[51.4, 35.7]`, `date_of_accident: new Date()`, `dead_count: 0`, `has_witness: false`, `news_number: 10`, `officer: ""`, `injured_count: 0`, `completion_date: new Date()`, `sync_status: "synced"`, `review_status`, `updatedAt`, `createdAt`, plus relations `officer` and `attachments`.
- `seedFile(uploaderId)` inserts a `file` with `name`, `type: "image/png"`, `size: 1`, and `relations: { uploader: { _ids: uploaderId } }`.

Assertions (one Deno test each):
- `accident.reviewUpdate updates field and keeps review_status`: Manager patches `{ location: Point([51.5, 35.8]), kilometer: 45, meter: 200 }`; result has new values, `review_status` remains `under_review`, `updatedAt` moved.
- `accident.reviewUpdate refuses field edit outside under_review`: for `returned`, `approved`, `completed`, field patch throws the policy field-lock message; nothing changes.
- `accident.reviewUpdate allows office attachments while approved and refuses after completed`: patch `attachmentsIds` in `approved` succeeds; same in `completed` throws the office-lock message.
- `accident.reviewUpdate refuses stale updatedAt`: send old date; throws `گزارش هم‌زمان تغییر کرده است` and stored `kilometer` unchanged.
- `accident.reviewUpdate refuses non-editor and foreign scope`: Patrol actor throws permission; Manager on a report whose officer relation is absent or non-Patrol gets not-found text.
- `accident.reviewUpdate validates read-only/unknown keys`: `patch: { serial: 9 }` and `patch: { officerId: ... }` throw at validation; `patch: {}` throws the empty-patch message.
- `accident.reviewUpdate clears fields and relations`: patch `{ travel_direction: null, roadDefectsIds: [], collisionTypeId: null }`; stored `travel_direction` is absent, stored `road_defects`/`collision_type` relations are empty.
- `accident.reviewUpdate links new upload, preserves existing link and refuses foreign upload`: with existing attachment A and new file B uploaded by Manager, patch `attachmentsIds: [A, B]`; relation holds A and B and A's file row still exists. Patch `attachmentsIds: []` clears the relation. New file C uploaded by another user is refused (`فایل انتخاب‌شده یافت نشد یا قابل پیوست نیست`). Patch with stale/unlinked id also refused.

- [ ] **Step 2: Run it and verify failure**

Run: `cd back && deno test -A test/review-edit-test.ts`
Expected: FAIL because `accident.reviewUpdate` is not registered.

- [ ] **Step 3: Implement attachment checker**

`back/src/shared/reviewEditAttachments.ts`:

```ts
import { ObjectId } from "@deps";
import { file } from "../../mod.ts";
import { throwError } from "@lib";

export const assertReviewAttachments = async ({
  currentIds,
  nextIds,
  actorId,
}: {
  currentIds: Iterable<string>;
  nextIds: string[];
  actorId: string;
}): Promise<void> => {
  const current = new Set(currentIds);
  const fresh = [...new Set(nextIds)].filter((id) => !current.has(id));
  if (fresh.length === 0) return;
  const rows = await file.find({
    filters: { _id: { $in: fresh.map((id) => new ObjectId(id)) } },
    projection: { _id: 1, uploader: { _id: 1 } },
  }).toArray() as Array<{ _id: ObjectId; uploader?: { _id?: ObjectId } }>;
  if (rows.length !== fresh.length) {
    return throwError("فایل انتخاب‌شده یافت نشد یا قابل پیوست نیست");
  }
  for (const row of rows) {
    if (String(row.uploader?._id ?? "") !== actorId) {
      return throwError("فایل انتخاب‌شده یافت نشد یا قابل پیوست نیست");
    }
  }
};
```

- [ ] **Step 4: Implement validator and act**

`reviewUpdate.val.ts`: strict `patch` object with only the Task 1 accident field/office keys. Wrap scalar pure fields as `optional(nullable(...))` so `null` can clear; array/object fields as `optional(nullable(...))` where clearing is meaningful; single relation ids as `optional(nullable(objectIdValidation))`; multi relations and `attachmentsIds` as `optional(array(objectIdValidation))`. Use `coerce(date(), string(), (v) => new Date(v))` for `date_of_accident` and `police_arrival_time`. Also:

```ts
set: object({
  _id: objectIdValidation,
  expectedUpdatedAt: coerce(date(), string(), (value) => new Date(value)),
  patch: object({ ...allowed }),
}),
get: selectStruct("accident", 1),
```

`reviewUpdate.fn.ts`:
1. Read `{ _id, expectedUpdatedAt, patch }`; reject non-editor with `شما اجازه ویرایش گزارش‌های بررسی را ندارید`.
2. `ObjectId.isValid(_id)` guard; `scope = await reviewScopeFor(user)`.
3. Load `{ _id, review_status, updatedAt, attachments: { _id: 1 } }` with filter `{ _id, ...scope }`; not found → `گزارش یافت نشد یا دسترسی ندارید`.
4. Run `reviewEditRefusal({ source: "accident", status: existing.review_status, keys: Object.keys(patch) })` and `reviewPatchValueError`; throw on either.
5. If `attachmentsIds` is an array, call `assertReviewAttachments` with current attachment ids, next ids and `String(user._id)`.
6. `splitReviewRelations("accident", patch)`; build `updateSet = { updatedAt: new Date(), ...docNonNull }` and `unset = { ...docNullKeys }`; null pure values become `$unset` keys, not `$set` values.
7. Atomic guarded update using `accident.findOneAndUpdate` with filter `{ _id, ...scope, ...(existing.review_status ? { review_status: existing.review_status } : { review_status: { $exists: false } }), updatedAt: existing.updatedAt }`. If no result: re-read with scope; if missing → not-found; if `updatedAt` differs from `expectedUpdatedAt` → `گزارش هم‌زمان تغییر کرده است. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.`; else re-run refusal and throw it or `ویرایش گزارش انجام نشد. دوباره تلاش کنید.`.
8. For each `[relation, payload]` in `relations`, call `accident.addRelation({ filters: { _id }, relations: { [relation]: payload } as never, replace: true, projection: { _id: 1 } })`.
9. Return `accident.findOne({ filters: { _id, ...scope }, projection: get })`.

`reviewUpdate/mod.ts`: `setAct` with `schema: "accident"`, `actName: "reviewUpdate"`, `preAct: [setTokens, setUser, grantAccess({ levels: ["Manager", "Ghost", "OrgHead", "UnitHead"] })]`, validator, `validationRunType: "create"`. Register `reviewUpdateSetup()` in `back/src/accident/mod.ts`.

- [ ] **Step 5: Run act test and typecheck**

Run: `cd back && deno test -A test/review-edit-test.ts && deno check mod.ts`
Expected: PASS for all accident tests and clean check.

---

### Task 3: `incident_report.reviewUpdate` act and tests

**Files:**
- Create: `back/src/incident_report/reviewUpdate/reviewUpdate.val.ts`
- Create: `back/src/incident_report/reviewUpdate/reviewUpdate.fn.ts`
- Create: `back/src/incident_report/reviewUpdate/mod.ts`
- Modify: `back/src/incident_report/mod.ts`
- Modify: `back/test/review-edit-test.ts`

**Interfaces:**
- Consumes: Task 1 policy/relation splitter, Task 2 `assertReviewAttachments`, `incident_report_pure_set` from `back/src/incident_report/setSchema.ts`, `reviewScopeFor`.
- Produces: `incident_report.reviewUpdate` act with the same `set { _id, expectedUpdatedAt, patch }` and `get = selectStruct("incident_report", 1)`.

- [ ] **Step 1: Add failing incident_report tests to `review-edit-test.ts`**

Seed `incident_report` rows with `form_definition_id: new ObjectId()`, `form_title`, `serial`, `report_id: INC-...`, `reported_at`, `occurred_at`, `description`, `sync_status: "synced"`, `review_status`, `location`, `updatedAt`, `createdAt`, relation `officer` = Patrol user, and optional attachment relations. Tests:
- `incident_report.reviewUpdate updates description/location and preserves lifecycle fields`: patch `{ description: "اصلاح", location: Point([51.2, 35.3]) }`; persisted; `form_definition_id` and `review_status` unchanged; `updatedAt` moved.
- `incident_report.reviewUpdate refuses lifecycle and provenance keys at validation`: `patch: { form_definition_id: newId }`, `patch: { review_status: "approved" }`, `patch: { serial: 99 }`, `patch: { form_answers: {} }` all throw validation errors.
- `incident_report.reviewUpdate enforces field/office locks`: field patch refused in `returned`/`approved`/`completed`; attachment patch accepted in `approved`, refused in `completed`.
- `incident_report.reviewUpdate rejects stale expectedUpdatedAt and foreign scope` with the same messages as Task 2.
- `incident_report.reviewUpdate replaces and clears relations`: patch `{ roadDefectsIds: [defectId], attachmentsIds: [], travel_direction: null }`; relation `road_defects` contains `defectId`, attachments cleared, `travel_direction` absent; patch `{ roadDefectsIds: [] }` clears defects.
- `incident_report.reviewUpdate attachment ownership`: new upload by another user refused; existing linked file allowed.

- [ ] **Step 2: Run and verify failure**

Run: `cd back && deno test -A test/review-edit-test.ts`
Expected: FAIL because `incident_report.reviewUpdate` is not registered.

- [ ] **Step 3: Implement validator, act and registration**

`reviewUpdate.val.ts`: build `patch` strict object from the Task 1 `incident_report` keys using `incident_report_pure_set` schemas for pure fields (wrapping optional schemas with `nullable`), `nullable(objectIdValidation)` for single relations, `array(objectIdValidation)` for multi relations and `attachmentsIds`, plus `_id` and `expectedUpdatedAt` exactly as Task 2. Do not include `form_definition_id`, `serial`, `report_id`, `review_status`, `sync_status`, `form_answers`, `dynamic_answers`, `form_version`, `review_reason`, `reviewed_at`, `completed_at`, `synced_at`, `rejection_reason`, `client_report_uuid`, `reported_at`, `officerId`, `patrolUnitId`, `vehicleId`.

`reviewUpdate.fn.ts`: same 9-step algorithm as Task 2 with source `incident_report` and `incident_report` model. For `$unset`, apply null scalar values. For relations, call `incident_report.addRelation` with `replace: true` for every provided relation (including empty `_ids`). Never write `form_definition_id` or lifecycle keys even if present after validation.

`reviewUpdate/mod.ts`: same preAct levels as Task 2, `schema: "incident_report"`, `actName: "reviewUpdate"`, `validationRunType: "create"`. Register in `back/src/incident_report/mod.ts`.

- [ ] **Step 4: Run tests and check**

Run: `cd back && deno test -A test/review-edit-test.ts && deno check mod.ts`
Expected: PASS for both models and clean check.

---

### Task 4: Regenerate declarations and add frontend actions

**Files:**
- Modify: `back/declarations/selectInp.ts` (generated)
- Modify: `front/src/types/declarations/selectInp.ts` (copied generated)
- Modify: `front/src/services/patrol-projections.ts`
- Create: `front/src/app/actions/accident/reviewUpdate.ts`
- Create: `front/src/app/actions/incident_report/reviewUpdate.ts`

**Interfaces:**
- Produces:
  - `reviewUpdateProjection` in `patrol-projections.ts`: `{ ...reviewProjection, updatedAt: 1 } as const`.
  - `reviewUpdate(request: ReqType["main"]["accident"]["reviewUpdate"])` from `actions/accident/reviewUpdate.ts`.
  - `reviewUpdateIncidentReport(request: ReqType["main"]["incident_report"]["reviewUpdate"])` from `actions/incident_report/reviewUpdate.ts`.

- [ ] **Step 1: Regenerate and copy declarations**

Run: `cd back && TYPE_GENERATION=true SERVER_PORT=14098 deno run -A ./mod.ts`
Then: `cp back/declarations/selectInp.ts front/src/types/declarations/selectInp.ts`
Verify the generated `ReqType` includes `main.accident.reviewUpdate` and `main.incident_report.reviewUpdate` with `set._id`, `set.expectedUpdatedAt`, `set.patch`.

- [ ] **Step 2: Add projection and actions**

In `patrol-projections.ts` add:

```ts
export const reviewUpdateProjection = {
  ...reviewProjection,
  updatedAt: 1,
} as const;
```

Mirror `actions/accident/reviewReport.ts` for `reviewUpdate` (model `accident`, act `reviewUpdate`, get `{ ...reviewUpdateProjection, ...request.get } as never`). Mirror `actions/incident_report/reviewReport.ts` for `reviewUpdateIncidentReport` (model `incident_report`, act `reviewUpdate`, same projection merge).

- [ ] **Step 3: Typecheck actions**

Run: `cd front && ./node_modules/.bin/tsc --noEmit -p tsconfig.json`
Expected: exit 0 (three pre-existing lint warnings are unrelated).

---

### Task 5: Pure plate and upload-kind helpers

**Files:**
- Create: `front/src/utils/plate.ts`
- Create: `front/src/utils/review-upload.ts`
- Create: `.workbuddy-ai/tools/review-edit-test.py`
- Create: `.workbuddy-ai/tools/review-edit.test.mjs`

**Interfaces:**
- `plate.ts` (no runtime imports):
  - `type PlateKind = "national" | "motorcycle" | "free_zone_permanent" | "free_zone_temporary" | "temporary_special" | "unavailable"`
  - `PLATE_KIND_LABELS: Record<PlateKind, string>`
  - `NATIONAL_LETTERS: readonly string[]` = الف…ی plus `D`, `S`.
  - `PLATE_PART_SPECS: Record<PlateKind, readonly { key: string; label: string; digits?: number; select?: readonly string[] }[]>` with national `[prefix 2, letter select, serial 3, iran 2]`, motorcycle `[top 3, bottom 5]`, free_zone_permanent `[main 5, code 2]`, free_zone_temporary `[top 5, part1 2, bottom 4]`, temporary_special `[prefix 2, serial 3, top_code 2, lower_first 2, lower_second 2]`, unavailable `[]`.
  - `normalizePlateDigits(value: string): string` → ASCII digits only, preserving leading zeros; maps Persian ۰-۹, Arabic ٠-٩, Latin 0-9; drops other chars.
  - `normalizePlatePart(spec, value): string` → digits specs apply `normalizePlateDigits(...).slice(0, spec.digits)`; select returns canonical label or empty.
  - `plateKindFromPlaqueTypeName(name?: string): PlateKind | undefined`
  - `plaqueTypeNameForKind(kind: PlateKind): string`
  - `platePartsToTuple(parts: string[]): [string, string, string]` → `[parts[0] ?? "", parts[1] ?? "", parts.slice(2).filter(Boolean).join(" ")].map(s => s.trim())`; national with `[prefix, letter, serial, iran]` stores third as `serial` + `" ایران "` + `iran` when `iran` exists.
  - `platePartsFromTuple(kind: PlateKind, value?: [string, string, string] | string): string[]` → inverse of the above; numeric groups extracted from the third slot for national and split on whitespace for multi-part kinds.
  - `validatePlateParts(kind: PlateKind, parts: string[]): string | null` → for numbered kinds require exact digit lengths and a letter for national; return Persian error string; unavailable always valid.
  - `plateSummary(kind: PlateKind, parts: string[]): string` → Persian-digit LTR display string; `""` for unavailable.
- `review-upload.ts`:
  - `uploadKindFor(file: { name: string; type: string }): "image" | "video" | "doc" | "geo" | "json"`

- [ ] **Step 1: Write failing pure assertions**

Create `.workbuddy-ai/tools/review-edit.test.mjs` with plate/upload assertions:

```js
import assert from "node:assert/strict";
import {
  normalizePlateDigits,
  platePartsFromTuple,
  platePartsToTuple,
  plateSummary,
  validatePlateParts,
  PLATE_PART_SPECS,
} from "./plate.js";
import { uploadKindFor } from "./review-upload.js";

assert.equal(normalizePlateDigits("۱۲۳٤٥6"), "123456");
assert.equal(normalizePlateDigits("۰۰۲"), "002");
assert.equal(PLATE_PART_SPECS.national.length, 4);
assert.equal(PLATE_PART_SPECS.temporary_special.length, 5);
assert.equal(validatePlateParts("national", ["12", "ب", "345", "67"]), null);
assert.ok(validatePlateParts("national", ["1", "ب", "345", "67"]));
assert.equal(validatePlateParts("unavailable", []), null);
assert.deepEqual(platePartsToTuple(["12", "ب", "345"]), ["12", "ب", "345"]);
assert.equal(plateSummary("national", ["12", "ب", "345", "67"]), "۱۲ ب ۳۴۵ ایران ۶۷");
assert.deepEqual(
  platePartsFromTuple("national", platePartsToTuple(["12", "ب", "345", "67"])),
  ["12", "ب", "345", "67"],
);
assert.deepEqual(
  platePartsFromTuple("temporary_special", platePartsToTuple(["12", "345", "67", "89", "9"])),
  ["12", "345", "67", "89", "9"],
);
assert.equal(uploadKindFor({ name: "a.png", type: "image/png" }), "image");
assert.equal(uploadKindFor({ name: "a.mp4", type: "video/mp4" }), "video");
assert.equal(uploadKindFor({ name: "a.geojson", type: "application/geo+json" }), "geo");
assert.equal(uploadKindFor({ name: "a.pdf", type: "application/pdf" }), "doc");
```

Create `.workbuddy-ai/tools/review-edit-test.py` modeled on `review-center-test.py`: run `tsc` on the selected `front/src/utils/*.ts` files into a temp dir, move emitted `plate.js`, `review-upload.js`, `review-edit.js`, `review-export.js`, `api-response.js` (as they exist) to the temp root, copy `review-edit.test.mjs`, run `node test.mjs`. For this task compile only `plate.ts` and `review-upload.ts`; later tasks add files.

- [ ] **Step 2: Run and verify failure**

Run: `python3 .workbuddy-ai/tools/review-edit-test.py`
Expected: FAIL because `plate.ts`/`review-upload.ts` do not exist.

- [ ] **Step 3: Implement helpers**

Implement the functions above. Keep `plate.ts` free of runtime imports so the emitted JS runs directly in Node. `uploadKindFor`: image MIME → image, video MIME → video, `.json`/`.geojson`/JSON MIME → geo, otherwise doc.

- [ ] **Step 4: Run pure test**

Run: `python3 .workbuddy-ai/tools/review-edit-test.py`
Expected: PASS.

---

### Task 6: Pure patch/diff/validation/export helpers

**Files:**
- Create: `front/src/utils/review-edit.ts`
- Create: `front/src/utils/review-export.ts`
- Modify: `front/src/types/report-detail.ts` (add `date_of_accident?: string` and `seri?: number` to `ReportDetailDoc`)
- Modify: `.workbuddy-ai/tools/review-edit-test.py` (compile `review-edit.ts` and `review-export.ts`)
- Modify: `.workbuddy-ai/tools/review-edit.test.mjs`

**Interfaces:**
- `ReviewPatch = Record<string, unknown>`
- `type ReviewDiffRow = { key: string; label: string; group: "field" | "office"; before: string; after: string }`
- `cloneReportForDraft(report: ReportDetailDoc): ReportDetailDoc`
- `buildReviewPatch(source: ReportSource, baseline: ReportDetailDoc, draft: ReportDetailDoc): ReviewPatch`
- `reviewDiff(source: ReportSource, baseline: ReportDetailDoc, draft: ReportDetailDoc): ReviewDiffRow[]`
- `isReviewDirty(source: ReportSource, baseline: ReportDetailDoc, draft: ReportDetailDoc): boolean`
- `decisionBlockedByDirty(action: ReviewAction, dirty: boolean): boolean` → true only for `approve` and `complete` when dirty.
- `reviewDraftError(source: ReportSource, baseline: ReportDetailDoc, draft: ReportDetailDoc): string | null`
- `parseLocationInput(latText: string, lngText: string): { point?: GeoPoint; error?: string }`
- `parseKilometerInput(kilometerText: string, meterText: string): { kilometer?: number; meter?: number; error?: string }`
- `dateTimeInputValue(value?: string): string` and `isoFromDateTimeInput(value: string): string | undefined`
- `buildReviewExportJson(source: ReportSource, report: ReportDetailDoc, now?: Date): string`
- `reviewExportFilename(source: ReportSource, report: ReportDetailDoc): string`
- `buildReviewPrintHtml(source: ReportSource, report: ReportDetailDoc): string`

**Patch rules (exact):**
- Compare only Task 1 editable keys for the source. Pure/array fields compare `doc[key]`. Relation ids come from the doc's refs (`province?._id`, etc.); multi relations from `refArrays.map(r => r._id)`; `attachmentsIds` from `attachments.map(a => a._id)`.
- Missing draft value compared against a defined baseline emits `null` for scalar/single-relation keys and `[]` for multi/array keys. Changed arrays always emit the full new array, including `[]`. Clear attachments emits `[]`.
- `vehicle_dtos` replacement must preserve untouched vehicle fields; no new DTO normalization.
- Diff rows use Persian labels and group `"office"` only for `attachmentsIds`; arrays summarize as `«N مورد»` before/after (Persian digits via `toLocaleString("fa-IR")`).
- `reviewDraftError` validates the built patch: coordinates, km/meter, counts, `gps_accuracy`, vehicle `year` (1300–1500 if present), people `age` (0–120 if present), facility `quantity` (positive if present), plate via `validatePlateParts` when a vehicle has `plaque_no`; return the first Persian error.
- `parseKilometerInput` accepts `44`, `44+300`, `44.300`; decimal fraction after `.` becomes meter (`300`, `3` → `300`? Use `Math.round(Number("0."+frac)*1000)` capped 999); rejects negative/non-numeric/meter >999.
- Export JSON is `JSON.stringify({ exportedAt: now.toISOString(), source, report }, null, 2)`; filename `report-<report_id or _id>.json` with unsafe chars replaced by `-`; print HTML escapes `<`, `>`, `&`, `"`.

- [ ] **Step 1: Add failing assertions**

Extend `.mjs`:

```js
import {
  buildReviewPatch, decisionBlockedByDirty, isReviewDirty,
  parseKilometerInput, parseLocationInput, reviewDiff, reviewDraftError,
} from "./review-edit.js";
import {
  buildReviewExportJson, buildReviewPrintHtml, reviewExportFilename,
} from "./review-export.js";

const baseline = {
  _id: "a1", report_id: "REP-2026-000001", serial: 1,
  review_status: "under_review", updatedAt: "2026-12-23T10:00:00.000Z",
  kilometer: 44, meter: 300, travel_direction: "تهران - قم",
  location: { type: "Point", coordinates: [51.4, 35.7] },
  attachments: [{ _id: "f1", name: "a.png" }],
  road_defects: [{ _id: "d1", name: "چاله" }],
  vehicle_dtos: [{ plaque_no: ["12", "ب", "345"], passenger_dtos: [] }],
};
assert.equal(isReviewDirty("accident", baseline, baseline), false);
const draft = {
  ...baseline, kilometer: 45,
  attachments: [], road_defects: [],
  vehicle_dtos: [{ ...baseline.vehicle_dtos[0], plaque_no: ["12", "ب", "345", "67"] }],
};
const patch = buildReviewPatch("accident", baseline, draft);
assert.equal(patch.kilometer, 45);
assert.deepEqual(patch.roadDefectsIds, []);
assert.deepEqual(patch.attachmentsIds, []);
assert.equal(patch.vehicle_dtos[0].plaque_no[3], "67");
assert.equal(decisionBlockedByDirty("approve", true), true);
assert.equal(decisionBlockedByDirty("return", true), false);
assert.equal(decisionBlockedByDirty("complete", false), false);
assert.ok(reviewDiff("accident", baseline, draft).some((r) => r.label === "کیلومتر"));
assert.equal(parseKilometerInput("44+300").kilometer, 44);
assert.equal(parseKilometerInput("44+300").meter, 300);
assert.ok(parseKilometerInput("-1+0").error);
assert.ok(parseLocationInput("91", "51").error);
assert.equal(parseLocationInput("35.7", "51.4").point.coordinates[0], 51.4);
assert.ok(reviewDraftError("accident", baseline, { ...baseline, vehicle_dtos: [{ plaque_no: ["1", "ب", "345"] }] }));
const json = buildReviewExportJson("accident", baseline, new Date("2026-12-23T00:00:00Z"));
assert.equal(JSON.parse(json).source, "accident");
assert.equal(JSON.parse(json).exportedAt, "2026-12-23T00:00:00.000Z");
assert.equal(reviewExportFilename("accident", baseline), "report-REP-2026-000001.json");
assert.ok(buildReviewPrintHtml("accident", { ...baseline, travel_direction: "<x>" }).includes("&lt;x&gt;"));
```

- [ ] **Step 2: Run and verify failure**

Run: `python3 .workbuddy-ai/tools/review-edit-test.py`
Expected: FAIL because modules do not exist.

- [ ] **Step 3: Implement `review-edit.ts` and `review-export.ts`**

Use only `import type` in `review-edit.ts`; import runtime helpers from `./plate` and `./review-upload` only if the test transport supports relative imports (the Python runner keeps emitted files in one temp root, so relative `./plate` works). Keep label maps and key lists matching Task 1 exactly. Add the two missing `ReportDetailDoc` fields in `front/src/types/report-detail.ts` and include `date_of_accident` in the existing accident detail projection? `getReportDetail.ts` already projects `date_of_accident`; the type only lacked it.

- [ ] **Step 4: Run pure test**

Run: `python3 .workbuddy-ai/tools/review-edit-test.py`
Expected: PASS.

---

### Task 7: Editor shell, basic fields, review-action gating and page wiring

**Files:**
- Modify: `front/src/components/patrol/ui.tsx` (add `UnavailableNote`)
- Modify: `front/src/utils/api-response.ts` (pass through new review-edit messages)
- Create: `front/src/components/patrol/editor/lookups.ts`
- Create: `front/src/components/patrol/editor/BasicFieldsEditor.tsx`
- Create: `front/src/components/patrol/editor/ReviewCaseEditor.tsx`
- Modify: `front/src/components/patrol/ReviewActions.tsx`
- Modify: `front/src/components/patrol/ReportDetail.tsx`
- Modify: `front/src/components/patrol/ReportLocationMap.tsx`
- Modify: `front/src/components/patrol/ReportLocationMapClient.tsx`
- Modify: `front/src/app/patrol-manager/reports/[id]/page.tsx`

**Interfaces:**
- `UnavailableNote({ children }: { children: React.ReactNode })` renders `Notice tone="amber"` with a small title `در مدل داده فعلی پشتیبانی نمی‌شود`.
- `EditorLookups = Record<string, RefOption[]>` from `useEditorLookups()`, loading the existing `gets` actions with `page: 1, limit: 200`, `get: { _id: 1, name: 1 }` for: `collision_type`, `road_defect`, `equipment_damage`, `light_status`, `road_surface_condition`, `air_status`, `incident_severity`, `position`, `vehicle_type`, `plaque_type`, `province`, `city`, `road`, `traffic_zone`, `city_zone`, `shoulder_status`, `road_situation`, `type`, `ruling_type`, `color`, `motion_direction`, `licence_type`, `fault_status`, `insurance_co`, `body_insurance_co`, `max_damage_section`, `area_usage`.
- `ReviewEditorController = { source, baseline, draft, canEditFields, canEditOffice, lookups, update(updater), saveFirst(): Promise<boolean> }`.
- `ReviewCaseEditor({ report, source, organizationId, onRefresh })`.
- `ReportLocationMap`/`ReportLocationMapClient` accept optional `onPick?: (point: GeoPoint) => void`; `ExpandableReportMap` accepts `onPick` and passes it to its large modal map.
- `ReviewActions` gains optional `dirty?: boolean`, `onSaveFirst?: () => Promise<boolean>`.

- [ ] **Step 1: Add failing API error-message assertions**

Extend `.mjs` with:

```js
import { getPatrolErrorMessage } from "./api-response.js";
for (const msg of [
  "گزارش هم‌زمان تغییر کرده است. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.",
  "ویرایش فیلدهای گزارش فقط در وضعیت «در حال بررسی» امکان‌پذیر است",
  "ویرایش مستندات گزارش پس از تکمیل امکان‌پذیر نیست",
  "هیچ تغییری برای ذخیره وجود ندارد",
  "فایل انتخاب‌شده یافت نشد یا قابل پیوست نیست",
]) {
  assert.equal(getPatrolErrorMessage(new Error(msg)), msg);
}
```

Add `api-response.ts` to the Python runner compile list and run `python3 .workbuddy-ai/tools/review-edit-test.py`; expected FAIL for the new branches.

- [ ] **Step 2: Update error mapping and unavailable notice**

In `getPatrolErrorMessage`, before the final fallback return the message unchanged when it includes any of: `هم‌زمان`, `ویرایش فیلدهای گزارش`, `ویرایش مستندات`, `هیچ تغییری`, `در ویرایش بررسی`, `فایل انتخاب‌شده`, `مختصات`, `متر باید`, `تعداد فوتی`, `ویرایش گزارش انجام نشد`. Add `UnavailableNote` to `patrol/ui.tsx`.

- [ ] **Step 3: Add map pick support**

In `ReportLocationMapClient`, add a child `PickHandler` using `useMapEvents({ click(event) { onPick?.({ type: "Point", coordinates: [event.latlng.lng, event.latlng.lat] }); } })`; render it when `onPick` is provided. Pass `onPick` through `ReportLocationMap` and `ExpandableReportMap`'s big map only.

- [ ] **Step 4: Implement lookups and `BasicFieldsEditor`**

`lookups.ts` imports the existing `gets` server actions and returns `EditorLookups`; keys absent from actions are passed through existing `QUESTION_MODEL_LOADERS` where present. `BasicFieldsEditor` props: `{ source, draft, canEdit, lookups, onChange }`, where `onChange` is `(updater: (draft: ReportDetailDoc) => ReportDetailDoc) => void`.
- Accident: location lat/lng inputs (initialized from `draft.location?.coordinates`), date_of_accident datetime-local, travel_direction text, kilometer+meter inputs, dead_count/injured_count/news_number numbers, has_witness/police_present booleans as labeled checkboxes, police_expert_name, police_arrival_time datetime-local, officer_cause_description textarea, incident_payload fields when `draft.incident_type && draft.incident_type !== "accident"`, and `RefSelect` fields for collision_type, type, light_status, road_surface_condition, air_statuses (multi), road_situation, shoulder_status, position, province, city, road, traffic_zone, city_zone, ruling_type, area_usages (multi), croquis_type.
- Incident: occurred_at datetime-local, location pair, gps_accuracy, travel_direction, kilometer+meter, description textarea, is_hazard/needs_repair/follow_up_required checkboxes, temporary_action, and `RefSelect` fields for police_station, province, city, road, traffic_zone, city_zone, position, incident_severity, light_status, road_situation, shoulder_status, road_defects (multi), equipment_damages (multi), air_statuses (multi), road_surface_conditions (multi).
- When `!canEdit`, render values via existing read-only `Field` grid instead of inputs and show the field-lock reason. Always render `UnavailableNote` for report-type/form-answer editing: `تغییر نوع گزارش و ویرایش پاسخ‌های فرم در این نسخه پشتیبانی نمی‌شود؛ فقط فیلدهای ذخیره‌شده قابل ویرایش‌اند.` For accident also show `توضیحات دفتر جدا از فیلدهای موجود مدل داده ذخیره نمی‌شود.`

- [ ] **Step 5: Implement `ReviewCaseEditor`**

State: `draft` initialized from `cloneReportForDraft(report)`; `baseline` is the `report` prop; `saving`, `confirmOpen`, `compareOpen`, `error`, `formError`.
Derived: `patch = useMemo(() => buildReviewPatch(source, report, draft), [source, report, draft])`; `dirty = Object.keys(patch).length > 0`; `canEditFields = reviewFieldEditable(report.review_status)`; `canEditOffice = reviewOfficeEditable(report.review_status)`.
Actions:
- `update(updater)` sets draft.
- `resetDraft()` sets draft to clone of `report`.
- `persist()`: if `saving` return false; run `reviewDraftError(source, report, draft)`; if error set `formError` and return false; set `saving`; call `source === "incident_report" ? reviewUpdateIncidentReport(...) : reviewUpdate(...)` with `{ _id: report._id, expectedUpdatedAt: report.updatedAt ?? "", patch }`; `unwrapApiResponse(response)`; `await onRefresh()`; return true; catch `getPatrolErrorMessage(cause)` into `error`, return false; finally `saving=false`.
- `saveFirst()`: same validation/API call without opening the diff modal (for return action).
- `openConfirm()` validates then sets `confirmOpen`; confirm dialog shows `reviewDiff(source, report, draft)` table and `ذخیره تغییرات`/`انصراف`; save button calls `persist()` and closes on success.
- `compareOpen` dialog shows `reviewDiff` and `بازگشت به ویرایش`.
- `cancel` button when dirty opens a confirm dialog `تغییرات ذخیره‌نشده کنار گذاشته شوند؟` then resets draft.
- Render top toolbar: title `ویرایش پرونده`, dirty pill, buttons `مقایسه با نسخه ذخیره‌شده`, `ذخیره تغییرات`, `انصراف از تغییرات`; error/formError `Notice tone="rose"`. When `!canEditFields && !canEditOffice` show amber notice explaining read-only status. Pass `<ReviewExportBar report={report} source={source} />` only after Task 8 exists; otherwise omit (Task 8 adds it).
- Render `<ReportDetail report={draft} source={source} organizationId={organizationId} manager onRefresh={saveFirst-via-refresh? -> onRefresh} editor={controller} />` with `onRefresh={onRefresh}` for review actions and `editor` controller.

Dialogs can reuse the fixed overlay pattern from `ReviewActions` (`fixed inset-0 z-[2000] ...`), with `Button` and `MyInput`.

- [ ] **Step 6: Update `ReviewActions` and `ReportDetail`**

`ReviewActions`:
- Use `decisionBlockedByDirty(action, !!dirty)` to disable approve/complete when dirty; show amber notice `برای تأیید یا تکمیل، ابتدا تغییرات را ذخیره کنید.` whenever dirty and either action is available.
- Keep return clickable; in `run(action, reason)` before the API call, if `dirty && action === "return" && onSaveFirst`, call `const saved = await onSaveFirst(); if (!saved) return;`.
- When `report.review_status === "under_review"`, render `UnavailableNote`: `رد گزارش در مدل داده فعلی پشتیبانی نمی‌شود؛ برای اصلاح از «برگشت برای اصلاح» استفاده کنید.`
- When `source === "accident" && report.review_status === "approved"`, render `UnavailableNote`: `شماره سری و سریال کروکی و قفل تکمیل کروکی در مدل داده فعلی ذخیره نمی‌شود؛ تکمیل گزارش بدون این قفل انجام می‌شود.`

`ReportDetail`:
- Add optional `editor?: ReviewEditorController`.
- When `editor` present, pass `dirty={isReviewDirty(...)}` and `onSaveFirst={editor.saveFirst}` to `ReviewActions`.
- Summary card uses the `report` prop (which is the draft when editing).
- Map uses `report.location`/`report.gps_coords`; pass `onPick` from `ExpandableReportMap` to Basic editor only if `editor?.canEditFields`; simplest is to render `BasicFieldsEditor` with its own coordinate inputs and pass `onPick` as an extra prop to `BasicFieldsEditor`? Keep map pick in `BasicFieldsEditor`: render `ExpandableReportMap` in rail with `onPick` callback into draft location when `editor?.canEditFields`. In read-only mode unchanged.
- Accident block: `editor ? <BasicFieldsEditor .../> : <AccidentContext .../>`; then existing sections for now (Task 9 swaps Vehicle/People/Damage).
- Incident block: `ReportContext`, `FormAnswersSection`, plus `editor ? <BasicFieldsEditor .../> : ...` placed before `FormAnswersSection`.
- Attachments: keep `AttachmentGallery` until Task 8; Task 8 replaces with `AttachmentEditor` when editor is present.
- Remove the old `AccidentContext`/`ReportContext`? Keep for read-only org panels.

- [ ] **Step 7: Wire the manager page**

In `front/src/app/patrol-manager/reports/[id]/page.tsx`, replace the final `<ReportDetail ... />` with:

```tsx
<ReviewCaseEditor
  key={`${report._id}:${report.updatedAt ?? ""}:${source}`}
  report={report}
  source={source}
  organizationId={report.organization?._id}
  onRefresh={load}
/>
```

Keep the role gate `Manager|Ghost` and the existing auto-start logic unchanged.

- [ ] **Step 8: Verify pure + type/lint**

Run: `python3 .workbuddy-ai/tools/review-edit-test.py && cd front && ./node_modules/.bin/tsc --noEmit -p tsconfig.json && ./node_modules/.bin/next lint`
Expected: pure test PASS; tsc and lint exit 0 (three pre-existing warnings only).

---

### Task 8: Attachment editing, upload service and export bar

**Files:**
- Create: `front/src/services/review-files.ts`
- Create: `front/src/components/patrol/editor/AttachmentEditor.tsx`
- Create: `front/src/components/patrol/editor/ReviewExportBar.tsx`
- Modify: `front/src/components/patrol/ReportDetail.tsx`
- Modify: `front/src/components/patrol/editor/ReviewCaseEditor.tsx`

**Interfaces:**
- `uploadReviewFile(file: File): Promise<AttachmentDto>`:
  - computes `uploadKindFor(file)`.
  - sends `FormData` to `/api/proxy` with `formData.append("file", file)` and `formData.append("lesan-body", JSON.stringify({ service: "main", model: "file", act: "uploadFile", details: { set: { type }, get: { _id: 1, name: 1, type: 1, size: 1, path: 1, category: 1, sequence: 1 } } }))`.
  - `unwrapApiResponse<AttachmentDto>(await response.json())`; throw Persian error if no `_id`.
- `AttachmentEditor({ attachments, canEdit, onChange, onError? })`:
  - file input `multiple` accepts `image/*,video/*,.pdf,.json,.geojson`; uploads files sequentially, appends `{ _id, name, type, size, path }` into draft attachments; shows progress/disabled while uploading.
  - each existing/uploaded tile uses `href` and `mediaKind` from `report/attachment-viewer`, has preview link and a `حذف پیوند` button when `canEdit`; removal changes the array.
  - shows `UnavailableNote`: `حذف فایل در این نسخه فقط پیوند آن را از گزارش جدا می‌کند و فایل اصلی و نسخه‌های پیشین حفظ می‌شوند؛ خروجی ZIP پشتیبانی نمی‌شود.`
- `ReviewExportBar({ report, source })`: buttons `چاپ نسخه ذخیره‌شده` and `خروجی JSON`; print opens a new window, writes `buildReviewPrintHtml(source, report)`, calls `print`; JSON downloads a Blob named `reviewExportFilename(source, report)`. Both use the saved `report` prop, never the draft.

- [ ] **Step 1: Add failing pure assertion for print/JSON edge**

Extend `.mjs` with a clearing/escaping assertion already added in Task 6; add one for `reviewDraftError` with `plaque_parts`? Not needed. For this task no new pure helpers; verify via compile/lint.

- [ ] **Step 2: Implement service and components**

Implement `review-files.ts` with the existing mobile upload envelope pattern (`lesan-body`). Use `getPatrolErrorMessage` on failure and surface via `onError` / local `Notice`. `AttachmentEditor` uses `useId` for the file input id and `Button`.

In `ReviewCaseEditor`, render `<ReviewExportBar report={report} source={source} />` in the toolbar area. In `ReportDetail`, when `editor` is present pass `editor.draft.attachments ?? []`, `editor.canEditOffice`, and `onChange={(attachments) => editor.update((d) => ({ ...d, attachments }))}` to `AttachmentEditor`; otherwise keep `AttachmentGallery`.

- [ ] **Step 3: Verify compile/lint**

Run: `python3 .workbuddy-ai/tools/review-edit-test.py && cd front && ./node_modules/.bin/tsc --noEmit -p tsconfig.json && ./node_modules/.bin/next lint`
Expected: exit 0 (pre-existing warnings only).

---

### Task 9: Plate input, vehicle/people/damage editors

**Files:**
- Create: `front/src/components/patrol/editor/PlateInput.tsx`
- Create: `front/src/components/patrol/editor/VehicleEditor.tsx`
- Create: `front/src/components/patrol/editor/PeopleEditor.tsx`
- Create: `front/src/components/patrol/editor/DamageEditor.tsx`
- Modify: `front/src/components/patrol/ReportDetail.tsx`
- Modify: `front/src/components/patrol/editor/shared.tsx` (if created; otherwise put shared editor controls in `editor/shared.tsx` and import from all editors)

**Interfaces:**
- `PlateInput({ vehicle, lookups, disabled, onChange }: { vehicle: VehicleDto; lookups: EditorLookups; disabled?: boolean; onChange: (next: VehicleDto) => void })`:
  - derives `kind = plateKindFromPlaqueTypeName(vehicle.plaque_type?.name) ?? "national"`; parts via `platePartsFromTuple(kind, vehicle.plaque_no)`.
  - kind select options are `PLATE_KIND_LABELS`; on change calls `platePartsFromTuple([])` (clears parts) and sets `plaque_type` to the matching lookup option `{ _id, name }` if `lookups.plaque_type` contains a label matching `plaqueTypeNameForKind(kind)`; if no lookup match, keeps the previous `plaque_type` and leaves a notice that the type is stored only when a matching reference exists.
  - renders part inputs per `PLATE_PART_SPECS[kind]`; digits `dir="ltr"`, `inputMode="numeric"`, `maxLength`, value passed through `normalizePlateDigit` on change; letter select for national. On change emits `{ ...vehicle, plaque_no: kind === "unavailable" ? undefined : platePartsToTuple(parts), plaque_type }`.
  - on blur/validation error shows `validatePlateParts(kind, parts)` in rose text.
- `VehicleEditor({ vehicles, lookups, canEdit, onChange })`: renders cards in the existing `VehicleSection` shape plus edit controls. Actions: `افزودن خودرو` appends `{ passenger_dtos: [], max_damage_sections: [] }`; each card has `حذف خودرو` with `window.confirm("این خودرو و سرنشینان آن حذف شوند؟")`; driver is edited inline, never removed; passengers have add/remove and edit nested fields; plate uses `PlateInput`; vehicle fields bind to existing DTO keys (`vehicle_type`, `color`, `system`, `system_type`, `fault_status`, `final_status`, `insurance_co`, `insurance_no`, `insurance_date`, `body_insurance_co`, `body_insurance_no`, `body_insurance_date`, `insurance_warranty_limit`, `year`, `max_damage_sections` multi, `damage_section_other`, `print_number`, `motion_direction`, `plaque_usage`); `plate_image`/`insurance_image` are preserved and shown as read-only chips with a note that image replacement uses the attachments section. Add `UnavailableNote` in the section for cargo type and damage-line rows (model does not store them). When `!canEdit`, render the existing `VehicleSection` unchanged.
- `PeopleEditor({ people, pedestrians, lookups, canEdit, onChange })`: edits `people_dtos` cards (role ref, first/last name, sex select, age number, age_range text, injury_status ref, national_code, phone) and `pedestrian_dtos` cards (first/last, sex, national_code, injury_type/fault_status/total_reason refs where lookup exists). Add/remove buttons with confirm for removal; pedestrians section shown when `pedestrian_dtos` has rows or the report is a pedestrian collision? Use existing rows only, plus an add button `افزودن عابر پیاده` when there is at least one pedestrian row; no synthetic collision-type rule. When `!canEdit`, render `PeopleSection`.
- `DamageEditor({ damages, lookups, canEdit, onChange })`: edits `facility_damage_dtos` cards (asset_group ref, asset_code, damage_type text, damage_severity ref, quantity number, unit text, creates_hazard/needs_repair booleans, temporary_action, images preserved); add/remove cards; `creates_hazard` promoted in header like current card. Show `UnavailableNote` for damage lines/components/units beyond the existing DTO shape. When `!canEdit`, render `FacilityDamageSection`.

- [ ] **Step 1: Wire the new editors into `ReportDetail`**

In the accident branch when `editor` is present render:

```tsx
<VehicleEditor
  vehicles={editor.draft.vehicle_dtos ?? []}
  lookups={editor.lookups}
  canEdit={editor.canEditFields}
  onChange={(vehicle_dtos) => editor.update((d) => ({ ...d, vehicle_dtos }))}
/>
<PeopleEditor
  people={editor.draft.people_dtos ?? []}
  pedestrians={editor.draft.pedestrian_dtos ?? []}
  lookups={editor.lookups}
  canEdit={editor.canEditFields}
  onChange={(next) => editor.update((d) => ({ ...d, ...next }))}
/>
<DamageEditor
  damages={editor.draft.facility_damage_dtos ?? []}
  lookups={editor.lookups}
  canEdit={editor.canEditFields}
  onChange={(facility_damage_dtos) => editor.update((d) => ({ ...d, facility_damage_dtos }))}
/>
```

Otherwise keep the existing read-only components. In the incident branch keep `FormAnswersSection` and add `UnavailableNote` for form answer editing if not already in `BasicFieldsEditor`.

- [ ] **Step 2: Verify compile, lint and pure tests**

Run: `python3 .workbuddy-ai/tools/review-edit-test.py && cd front && ./node_modules/.bin/tsc --noEmit -p tsconfig.json && ./node_modules/.bin/next lint`
Expected: exit 0 (pre-existing warnings only).

---

### Task 10: Full Phase 2 verification and final audit

**Files:**
- No production changes unless verification reveals a defect.
- Check: `back/test/review-edit-policy-test.ts`, `back/test/review-edit-test.ts`, `.workbuddy-ai/tools/review-edit-test.py`, `.workbuddy-ai/tools/review-edit.test.mjs`.

- [ ] **Step 1: Run backend checks and DB tests one at a time**

Run, in order:
```bash
cd back && deno check mod.ts
deno test -A test/review-edit-policy-test.ts
deno test -A test/review-edit-test.ts
deno test -A test/oversight-list-test.ts
deno test -A test/oversight-review-bulk-test.ts
```
Expected: all PASS; report the exact test counts.

- [ ] **Step 2: Run frontend pure and invariant checks**

Run:
```bash
python3 .workbuddy-ai/tools/review-edit-test.py
python3 .workbuddy-ai/tools/audit-frontend-actions.py
python3 .workbuddy-ai/tools/panel-routing-test.py
python3 .workbuddy-ai/tools/review-center-test.py
```
Expected: all exit 0; the new review actions are discovered by the audit and no hand-built panel URLs are introduced.

- [ ] **Step 3: Run frontend typecheck and lint**

Run: `cd front && ./node_modules/.bin/tsc --noEmit -p tsconfig.json && ./node_modules/.bin/next lint`
Expected: exit 0; only the three pre-existing warnings (`TemporalTotalReasonChart.tsx`, `SeedTrafficZonesModal.tsx`, `select-styles.ts`).

- [ ] **Step 4: Confirm model boundary and declarations in sync**

Run:
```bash
git diff -- back/models
cmp -s back/declarations/selectInp.ts front/src/types/declarations/selectInp.ts && echo "declarations in sync"
```
Expected: empty `back/models` diff and `declarations in sync`.

- [ ] **Step 5: Report limitations with the implementation summary**

List these in the final report without pretending they shipped:
- reject action/model status (`FR-016` unavailable),
- sketch series/serial and completion sketch lock (`FR-018` unavailable; completion remains existing action with notice),
- separate office notes, cargo type, damage-line rows, linked person→vehicle, file logical delete/original version, ZIP export,
- incident-report form type/answers remain read-only; compare uses last saved console version because officer submission snapshots are not stored.
