# Patrol Data, Forms and Review Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bind form questions to real backend models, add road/organization geography and report attribution, backfill the live AHR data, rebuild AHR forms, and remove the patrol review editor's unsupported-feature warnings.

**Architecture:** Backend-first: extend models and shared policies, wire geography into road/organization/report acts, add seed upgrade + review transitions + form-answer editing + idempotent backfill act; then update frontend components/services and the mobile mapper; regenerate and copy declarations last.

**Tech Stack:** Deno/Lesan backend, MongoDB, shared `@forms` form engine, Next.js/React frontend, Expo mobile.

**Spec:** `docs/superpowers/specs/2026-12-27-patrol-data-forms-review-overhaul-design.md`

## Global Constraints

- Read `back/AGENTS.md`, `front/AGENTS.md` and `mobile/AGENTS.md` before touching each area.
- Backend tests start with `back/test/patrol_ops_env.ts`; local tests need a temp mongod on port 27018 (`MONGO_URI=mongodb://127.0.0.1:27018/`) and `ulimit -n 4096`.
- No comments unless existing file style requires explanatory comments; follow Persian UI copy exactly as in the spec.
- Do not overwrite explicit client input in geography resolution; never let Patrol file into another org.
- Never mutate existing used form definitions; archive-old + new draft + activate.
- `plaque_type` has 0 records and is excluded from reference option sources.
- `seedDemoOrganization` remains non-destructive unless `upgradeForms: true`.
- Do not touch the pre-existing uncommitted root `AGENTS.md`.

## Review Focus

- Patrol submission with only `roadId` must derive organization/province/city without widening org scope.
- Organization/road update changing province while keeping an incompatible city must fail with a Persian message, not orphan the city.
- `reviewTransfer`/batch reject failure for one row must not abort the rest; `duplicate` reject must reject a missing/self `report_id`.
- `complete` on an accident without `sketch_series`/`sketch_serial` must refuse even via batch, including Persian-digit input normalization.
- Backfill rerun must report `changed: 0` and never overwrite non-empty explicit values or raw `dynamic_answers`.

---

### Task 1: Models, shared policy, rebuild helper

**Files:**
- Modify: `back/models/road.ts`, `back/models/organization.ts`, `back/models/accident.ts`, `back/models/incident_report.ts`
- Create: `back/src/shared/reportGeography.ts`, `back/src/shared/reviewRelationsApply.ts`, `shared/form-engine/src/rebuild-answers.ts`
- Modify: `back/src/shared/reviewEditPolicy.ts`, `shared/form-engine/src/index.ts`
- Test: `back/test/review-edit-policy-test.ts`, `shared/form-engine/test/rebuild-answers-test.ts`

**Interfaces:**
- `assertCityInProvince(cityId: string|ObjectId, provinceId: string|ObjectId): Promise<{provinceId:string; cityId:string}>`
- `resolveReportGeography(input:{roadId?:string|null; organizationId?:string|null; provinceId?:string|null; cityId?:string|null}): Promise<{organizationId:string|null; roadId:string|null; provinceId:string|null; cityId:string|null}>`
- `applyReviewRelations(model, id, relations): Promise<void>` extracted from `reviewUpdate.fn.ts` for both models; accepts a model exposing `findOne/addRelation/removeRelation`.
- `rebuildAnswers(definition, existingDynamicAnswers): AnswerTree` in `@forms`; inverse of `buildDynamicAnswers` using `question_key` instance paths and `model_name`/`answer_id/ids`/`value`.

- [ ] **Step 1:** Add `city` relation to road, `province`/`city` relations to organization; add `rejected` review statuses, `review_reject_reason`, `review_duplicate_report_id`, `office_notes`, accident `sketch_series`/`sketch_serial`/`form_definition_id`/`form_title`/`form_icon`/`form_version`/`form_answers`, and `rejected`/`restored` review action enum entries.
- [ ] **Step 2:** Write `reportGeography.ts`, `reviewRelationsApply.ts`, and `rebuildAnswers`; extend `reviewEditPolicy.ts` office keys with `office_notes`/`sketch_*`, add `reviewFormAnswersEditable(status): boolean` and sketch digit validation/normalization (`toAsciiDigits`).
- [ ] **Step 3:** Add tests asserting rejected status is not editable, office keys editable only under_review|approved, sketch digit rules, and rebuildAnswers round-trips nested repeatables/reference ids while skipping file/unknown rows.
- [ ] **Step 4:** Run `deno test --allow-all` for the two new test files; expect PASS.
- [ ] **Step 5:** Commit.

### Task 2: Road and organization province/city acts

**Files:**
- Modify: `back/src/road/add/{add.val.ts,add.fn.ts}`, `back/src/road/update/{update.val.ts,update.fn.ts}`, `back/src/organization/add/{add.val.ts,add.fn.ts}`, `back/src/organization/update/{update.val.ts,update.fn.ts}`
- Test: `back/test/road-test.ts`, `back/test/organization-test.ts`

**Interfaces:** validators accept optional `cityId` (road) and `provinceId`/`cityId` (organization); `resolveReportGeography`/`assertCityInProvince` from Task 1 enforce city∈province.

- [ ] **Step 1:** Extend validators and fns with city/province relations and consistency rules from spec 7.1.4–7.1.5.
- [ ] **Step 2:** Add tests: add city in province succeeds; mismatched city rejected; province change without compatible city rejected; organization derives province/city from road when omitted.
- [ ] **Step 3:** Run road and organization tests; expect PASS.
- [ ] **Step 4:** Commit.

### Task 3: Report add attribution and accident form parity

**Files:**
- Modify: `back/src/accident/add/{add.val.ts,add.fn.ts}`, `back/src/accident/accidentSetSchema.ts`, `back/src/incident_report/add/{add.val.ts,add.fn.ts}`, `back/src/incident_report/setSchema.ts`
- Test: `back/test/accident-form-add-test.ts` (new), `back/test/incident-report-add-test.ts` (existing or new)

**Interfaces:** both add fns resolve filing org before geography and fill missing `organization`/`road`/`province`/`city` via `resolveReportGeography`; accident validates optional `form_definition_id` and snapshots title/icon/version/answers.

- [ ] **Step 1:** Add tests for road-only Patrol submission deriving org/province/city, city-zone lookup using derived city, accident form provenance snapshot, wrong-kind/inactive form rejected.
- [ ] **Step 2:** Reorder provenance resolution and call geography in both fns; extend accident validator/schema.
- [ ] **Step 3:** Run tests; expect PASS.
- [ ] **Step 4:** Commit.

### Task 4: Seed forms, upgrade and demo geography

**Files:**
- Modify: `back/src/user/seedDemoOrganization/{forms.ts,org.ts,seedDemoOrganization.val.ts,seedDemoOrganization.fn.ts}`
- Create: `back/src/user/seedDemoOrganization/ahr-forms.ts` (or keep in forms.ts; single file under 700 lines preferred)
- Test: `back/test/seed-demo-organization-test.ts`

**Interfaces:** `seedDemoOrganization` set accepts `{upgradeForms?: boolean}`; `activateDemoForms` returns `upgraded`, `drift`; new `ahrAccidentSeedForm` and corrected equipment damage form; `ensureDemoRoad`/`ensureDemoOrganization` fill missing province/city.

- [ ] **Step 1:** Add failing tests for upgraded form activation, draft archive, drift flag when `upgradeForms:false`, idempotent second run, demo geography fills.
- [ ] **Step 2:** Implement form definitions and upgrade/archive mechanics exactly per spec 7.3.3–7.3.4.
- [ ] **Step 3:** Run seed test; expect PASS.
- [ ] **Step 4:** Commit.

### Task 5: Review reject/restore and completion guard

**Files:**
- Modify: `back/src/incident_report/oversight/reviewTransition.ts`, `back/src/incident_report/reviewReport/reviewReport.{val.ts,fn.ts}`, `back/src/accident/reviewReport/reviewReport.val.ts` (and fn if needed), `back/src/incident_report/oversight/reviewReports/reviewReports.{val.ts,fn.ts}`, `back/src/accident/oversight` batch acts if present, `back/src/shared/reviewAdminPolicy.ts`
- Test: `back/test/review-reject-test.ts` (new)

**Interfaces:** `applyReviewTransition` accepts `rejectCode`/`duplicateReportId`, validates per spec, adds `rejected`/`restored` history entries, and refuses `complete` on accident without valid sketch fields.

- [ ] **Step 1:** Add failing tests for all reject codes, duplicate reference validation, restore, sketch completion guard with Persian digits, and batch per-row outcomes.
- [ ] **Step 2:** Implement transitions, validators, history labels, and guard.
- [ ] **Step 3:** Run test; expect PASS.
- [ ] **Step 4:** Commit.

### Task 6: Office/sketch fields and form-answer editing acts

**Files:**
- Modify: `back/src/accident/reviewUpdate/{reviewUpdate.val.ts,reviewUpdate.fn.ts}`, `back/src/incident_report/reviewUpdate/{reviewUpdate.val.ts,reviewUpdate.fn.ts}`
- Create: `back/src/accident/reviewUpdateFormAnswers/*`, `back/src/incident_report/reviewUpdateFormAnswers/*`
- Modify: `back/src/accident/mod.ts`, `back/src/incident_report/mod.ts`
- Test: `back/test/review-edit-test.ts`, `back/test/review-form-answers-test.ts` (new)

**Interfaces:** `reviewUpdate` accepts office fields; `reviewUpdateFormAnswers` accepts `{_id, expectedUpdatedAt, answers}` and validates/rebuilds bound fields and dynamic rows per spec 7.5.3.

- [ ] **Step 1:** Add failing tests for office field edits and form-answer save on both models, bound relation writes, legacy dynamic row preservation, non-editable target rejection, status/optimistic lock.
- [ ] **Step 2:** Implement shared `applyReviewRelations`, office keys, new acts.
- [ ] **Step 3:** Run tests; expect PASS.
- [ ] **Step 4:** Commit.

### Task 7: Backfill act

**Files:**
- Create: `back/src/incident_report/oversight/backfillReportData/{mod.ts,backfillReportData.fn.ts,backfillReportData.val.ts}`
- Modify: `back/src/incident_report/oversight/mod.ts` (or `back/src/incident_report/mod.ts`)
- Test: `back/test/report-backfill-test.ts` (new)

**Interfaces:** act `incident_report.backfillReportData` with spec 7.4 summary and set flags; mapping tables exported for tests (`backfillMappings.ts`).

- [ ] **Step 1:** Add pure mapping tests plus dry-run/apply/idempotency/date-time/form-provenance tests.
- [ ] **Step 2:** Implement act and mappings per spec 7.4.
- [ ] **Step 3:** Run test; expect PASS.
- [ ] **Step 4:** Commit.

### Task 8: Frontend RefSelect, builder and review UI

**Files:**
- Modify: `front/src/components/atoms/RefSelect.tsx`, `front/src/components/org/forms/{BindingEditor.tsx,FieldEditor.tsx,LivePreview.tsx}`, `front/src/components/patrol/{ReviewActions.tsx,editor/ReviewCaseEditor.tsx,editor/BasicFieldsEditor.tsx,admin/AdminCasesTab.tsx,admin/CaseAdminModal.tsx}`, `front/src/utils/{review-edit.ts,patrol-status.ts}`, `front/src/types/{patrol.ts,report-detail.ts}`, `front/src/services/{road-projections.ts,org-projections.ts,report-sources.ts}`
- Create: `front/src/components/org/forms/FormRenderer.tsx`, `front/src/components/patrol/editor/FormAnswersEditor.tsx`, `front/src/components/patrol/editor/OfficeEditor.tsx`, `front/src/app/actions/accident/reviewUpdateFormAnswers.ts`, `front/src/app/actions/incident_report/reviewUpdateFormAnswers.ts`
- Test: existing front checks (`pnpm exec tsc --noEmit`), unit tests if present.

- [ ] **Step 1:** Implement RefSelect + province/city cascades in road/org forms and getBindableRelations labels/pure lists backend (`back/src/form_definition/helpers.ts`, `getBindableRelations`).
- [ ] **Step 2:** Implement builder readable labels/option source banners.
- [ ] **Step 3:** Implement review reject/restore/office/sketch/form-answer editor and admin restore; remove only in-scope `UnavailableNote`s.
- [ ] **Step 4:** Run front typecheck/build; fix errors.
- [ ] **Step 5:** Commit.

### Task 9: Mobile mapper, declarations, verification

**Files:**
- Modify: `mobile/src/domain/{accident-mapper.ts,form-submission.ts}`, `back/declarations/selectInp.ts`, `front/src/types/declarations/selectInp.ts`
- Tests: `mobile/src/domain/*.test.ts`

- [ ] **Step 1:** Forward accident form provenance/answers in mobile mapper with tests.
- [ ] **Step 2:** Regenerate/copy declarations; run backend checks/tests, frontend typecheck/build, mobile typecheck/tests.
- [ ] **Step 3:** Commit and document VPS rollout + backfill dry-run/apply commands.

## Task 9 execution notes — rollout and backfill runbook

```bash
# 1) Local verification
cd back && deno check mod.ts
cd ../front && pnpm exec tsc --noEmit && pnpm run build
cd ../mobile && pnpm exec tsc --noEmit && pnpm exec vitest run

# 2) Deploy on VPS (repo: /home/suser/work/nejat-lesan; back pm2: nejat-bc:1400; front pm2: 3044)
ssh suser@46.245.98.207
cd /home/suser/work/nejat-lesan && git pull --ff-only
pm2 restart nejat-bc
# rebuild frontend with the project's production build/deploy step, then restart the front pm2 process
```

Backup before any write (run on VPS; adjust `--db`/auth to the production Mongo URI):

```bash
mongodump --uri="$MONGO_URI" --db=nejat \
  --collection=accidents --collection=incident_reports \
  --collection=roads --collection=organizations \
  --collection=form_definitions --out="/tmp/lesan-backup-$(date +%Y%m%d-%H%M%S)"
```

Call the live API through the front proxy (`http://46.245.98.207:3044/api/proxy`) with a Manager/Ghost token:

```bash
export TOKEN='<manager-or-ghost-token>'
export AHR_ORG='6ace44b37b5809e541947855'

call_act() {
  curl -sS -X POST http://46.245.98.207:3044/api/proxy \
    -H 'Content-Type: application/json' -H "token: $TOKEN" -d "$1"
}

# 3) Ensure AHR road/org province+city (idempotent seed upgrade)
call_act '{"service":"main","model":"user","act":"seedDemoOrganization","details":{"set":{"upgradeForms":false},"get":{}}}'

# 4) Backfill dry-run — inspect scanned/changed/geography/unmatchedValues
call_act "{\"service\":\"main\",\"model\":\"incident_report\",\"act\":\"backfillReportData\",\"details\":{\"set\":{\"dryRun\":true,\"defaultOrganizationId\":\"$AHR_ORG\"},\"get\":{}}}"

# 5) Backfill apply, then dry-run again to confirm changed: 0
call_act "{\"service\":\"main\",\"model\":\"incident_report\",\"act\":\"backfillReportData\",\"details\":{\"set\":{\"dryRun\":false,\"defaultOrganizationId\":\"$AHR_ORG\"},\"get\":{}}}"
call_act "{\"service\":\"main\",\"model\":\"incident_report\",\"act\":\"backfillReportData\",\"details\":{\"set\":{\"dryRun\":true,\"defaultOrganizationId\":\"$AHR_ORG\"},\"get\":{}}}"

# 6) Upgrade AHR forms (archives QA accident + malformed draft, creates active reference-based accident form and corrected equipment-damage form)
call_act '{"service":"main","model":"user","act":"seedDemoOrganization","details":{"set":{"upgradeForms":true},"get":{}}}'
```
