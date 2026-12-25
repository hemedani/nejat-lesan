# Patrol Review Case Editing — Design

Date: 2026-12-23
Status: proposed for approval
Scope: Phase 2 of the patrol review center — case editing, save/compare, completion and export (US-007, US-008, US-009, US-010, US-011, US-012, US-013, US-014, US-016, US-018, US-022; FR-007–014, FR-016, FR-018, FR-022; BR-003, BR-004, BR-009–014, BR-019–021, VR-001–004, VR-006, VR-007, VR-009–014, VR-020).

## Context

Phase 1 delivered the queue, archive, source-aware read-only case page and the existing
review actions. The reviewer can start review, return, approve and complete, but cannot
correct a case before deciding.

Phase 2 edits the **existing stored fields** of an `accident` or `incident_report` inside the
reviewer's scope. It does not add a second draft store, a parallel answer model, or a new
revision collection. The project constraint remains: **`back/models/*` is not changed**.

That constraint settles three spec items up front. They are shown as unavailable rather
than faked by overloading unrelated fields:

- **FR-016 reject (WF-08):** neither model has a review `rejected` status and the shared
  transition table has no `reject` action. Reject stays unavailable in the action bar.
- **SP-016 sketch series/serial and completion gate (FR-018, BR-014, VR-012):** neither
  model holds sketch fields. `accident.serial` is the internal report serial used by
  `REP-…`/sorting, so it must not be repurposed. Completion keeps its existing action;
  the completion dialog shows an explicit notice that sketch data and its gate are not
  stored by this data model.
- **Office notes / sketch metadata (ch. 16):** only existing fields are editable. For an
  accident, `officer_cause_description` remains the free-text description field; there is
  no separate office-note field to write.

Also unavailable by model shape: review-time person→vehicle linkage (BR-017 already
exists inside `vehicle_dtos[].passenger_dtos`), damaged-component rows with action/unit
(ch. 13 has no `damages[].lines[]`), cargo type, and file logical-delete/original-version
metadata. Files support add and unlink; unlinking removes the relation while leaving the
`file` row and bytes intact. ZIP export is not included (no client ZIP dependency); single
download and print/JSON are.

## Approaches considered

1. **Review-scoped editing over existing fields (chosen).** Add focused review-update acts
   with field/office locks and an optimistic `updatedAt` guard; render a source-aware
   editor over `ReportDetail`; save only the changed existing fields. Unsupported spec
   controls show a notice.
2. Base fields only. Smaller, but misses FR-009/010/011/012 and leaves the reviewer unable
   to fix the fields the spec cares about.
3. Store the missing spec model in `dynamic_answers`/`incident_payload` or repurpose
   `seri`/`serial`. Rejected: it creates a second source of truth, breaks analytics and
   search, and makes the insurance-letter phases read ambiguous data.

The user selected approach 1.

## Goals

- A reviewer can correct location, base/accident fields, vehicles/pedestrians/other people,
  and facility-damage cards in an `under_review` case, and office-side values (attachments;
  existing description fields where classified) until completion.
- Saves are patch-based, conflict-safe and leave no partial writes on refusal.
- Reviewer sees a dirty state, a confirm-save diff, a compare view against the last saved
  console version, and cannot approve/complete while dirty.
- Existing read-only org panels and existing Patrol/Manager `update` acts keep working.
- One request for the case remains the read path; saving refetches the case once.

## Non-goals

- Editing `form_answers`/`dynamic_answers` trees in the console. Form-filed reports keep
  their answer snapshot read-only; the editor edits the typed fields the console and
  analytics already read. Changing `form_definition_id` (report type) for an
  `incident_report` is therefore also read-only. The base report type shown on the case is
  the stored type; accident's existing `incident_type` and relation fields remain editable
  where they are the stored fields.
- Admin exceptional editing of approved/completed cases (Phase 6).
- Map geometry filters/layers and the full location workflow (Phase 3). Phase 2 includes
  only the location pair editor for FR-007.
- Any change to `back/models/*`.

## Backend design

### New acts

| Act | Collection | Purpose |
| --- | --- | --- |
| `accident.reviewUpdate` | `accident` | Review-scoped patch update |
| `incident_report.reviewUpdate` | `incident_report` | Review-scoped patch update |

Each lives under `back/src/<model>/reviewUpdate/{mod.ts,reviewUpdate.fn.ts,reviewUpdate.val.ts}`
and is registered in the existing model setup. Existing `update`, `reviewReport`,
`resubmitReport` acts are not repurposed.

Wire shape:

```ts
set: {
  _id: string;
  expectedUpdatedAt: string; // ISO date from the detail fetch
  patch: Record<string, unknown>; // only changed keys, allowlisted server-side
}
get: selectStruct("<model>", 1)
```

- `expectedUpdatedAt` is required and coerced to a date in the validator.
- `patch` is validated by a strict model-specific schema assembled from the existing
  `accidentSetSchema` + `accidentRelationSetSchema` (accident) and
  `incident_report_pure_set` + relation keys (incident_report), narrowed to the editable
  keys below. Unknown/read-only keys are validation errors, not silently dropped.
- Omitted keys are untouched. A `null` value clears an optional scalar/single relation
  where the model permits it; `[]` clears a multi-relation; array DTO fields replace the
  whole array. `attachmentsIds` is the complete desired attachment list (replace
  semantics), not an append list.
- An empty patch is refused so `updatedAt` cannot be bumped for nothing.

### Shared policy (server-authoritative)

Create `back/src/shared/reviewEditPolicy.ts` (pure, no model imports) used by both acts:

- `isReviewEditor(actor)`: `isManagerViewer(actor.level) || isOrgLeaderLevel(actor.level)`.
- `reviewActorScope(actor)`: existing `reviewScopeFor(actor)` from
  `incident_report/oversight/reviewTransition.ts` (`getOrgReportBase`); every read/update
  filter includes `_id` + this scope.
- Editable state rules:
  - `fieldEditable(status)` = `status === "under_review"`.
  - `officeEditable(status)` = `status === "under_review" || status === "approved"`.
  - `returned`, `completed`, `rejected` and legacy `submitted` without a review start are
    not editable until the reviewer starts review / the case is resubmitted; locks match
    BR-003/BR-004 and ch. 16.
- `classifyPatchKeys(model, keys)` → `{ field: string[], office: string[] }` based on the
  key map below. `reviewEditRefusal({ model, report, keys })` returns the Persian refusal
  for: not an editor, wrong status for any key class (field locked / office locked), or a
  patch containing no editable keys. Messages distinguish field lock from office lock.

Key map:

| Model | Field block (`under_review`) | Office block (`under_review`, `approved`) |
| --- | --- | --- |
| `accident` | `date_of_accident`, `location`, `travel_direction`, `kilometer`, `meter`, `dead_count`, `injured_count`, `has_witness`, `news_number`, `police_present`, `police_expert_name`, `police_arrival_time`, `officer_cause_description`, `incident_payload`, `vehicle_dtos`, `pedestrian_dtos`, `people_dtos`, `facility_damage_dtos`, and relation ids from the existing schema except identity/attribution (`officerId`, `patrolUnitId`, `vehicleId`, `organization`) and `attachmentsIds` | `attachmentsIds` |
| `incident_report` | `occurred_at`, `location`, `gps_coords`, `gps_accuracy`, `travel_direction`, `kilometer`, `meter`, `description`, `is_hazard`, `needs_repair`, `follow_up_required`, `temporary_action`, and existing relation ids except identity/attribution (`officerId`, `patrolUnitId`, `vehicleId`) and `attachmentsIds` | `attachmentsIds` |

`seri`, `serial`, `report_id`, `form_definition_id`, `form_answers`, `dynamic_answers`,
`review_status`, `review_reason`, `reviewed_at`, `completed_at`, `synced_at`,
`sync_status`, `updatedAt`, `createdAt`, `organization` and `submitted_from` are never
client-writable here.

### Update function

1. Resolve actor and scope; load the report by `_id` + scope projection
   `_id, review_status, sync_status, updatedAt`. Not found → generic «گزارش یافت نشد یا
   دسترسی ندارید» (no existence leak). Not an editor → Persian permission refusal.
2. Run `reviewEditRefusal` against the stored status and patch keys. Refuse before any
   write; the refusal message explains which lock applies.
3. Apply the update with an atomic guarded filter:

   ```ts
   { _id, ...scope, review_status: storedStatus ?? { $exists: false }, updatedAt: expectedDate }
   ```

   If no document matched, re-read status and `updatedAt`: report a conflict message if
   `updatedAt` moved, otherwise a state-lock message. This is the BR-030/VR-020 guard and
   keeps two reviewers from overwriting each other.
4. For `incident_report`, reuse `splitRelationIds` and `addRelation({ replace: true })`.
   For `accident`, write relations with the same single/multi payload shape as `add`
   (`replace: true` for each provided relation) and set pure fields via `$set`; write
   `updatedAt: new Date()` in the same `$set`. `attachmentsIds` is validated so every id
   exists in `file` and either already belongs to this report or was uploaded by the
   actor; then replace the report's `attachments` relation. Unlinked files are not deleted.
5. Return the updated document projection. The client refetches the full case once after
   a successful save.

`incident_report.reviewUpdate` never writes `form_definition_id`, `serial`, `report_id`,
or any review/sync lifecycle field.

### Completion

`incident_report/oversight/reviewTransition.ts` stays the single transition table. No
reject action is added. Phase 2 adds no sketch gate because there is no sketch field to
validate; the completion UI shows the unavailable notice and completion uses the existing
action. `ReviewActions` remains the only caller of `reviewReport`/`reviewIncidentReport`.

## Frontend design

### Pure helpers

- `front/src/utils/review-edit.ts`:
  - mirrored `fieldEditable`, `officeEditable`, `isReviewEditorLevel` for instant UI
    gating (server is authoritative);
  - `buildReviewPatch(source, baseline, draft)` → changed-key patch only;
  - `reviewDiff(baseline, draft, source)` → grouped added/removed/changed rows with Persian
    labels for the confirm-save and compare dialogs;
  - `isDirty` via patch length (not deep-equal of whole doc);
  - `validateLocationPair(lat, lng)`, `parseKilometer(text)` (`44+300` / `44.3`),
    `validateVehicleDraft`, `validatePersonDraft`, `validateFacilityDamageDraft` using the
    model's existing field constraints;
  - `formatPlateSummary` consumer helpers.
- `front/src/utils/plate.ts`: spec ch. 12 helpers — six plate types, part order/lengths,
  letter list (الف…ی plus D, S), Persian/Arabic/Latin digit normalization (`toLatinNumber`
  from `@forms`), leading-zero preservation, paste/typing length guards, clearing parts on
  type change, legacy temporary plate reconstruction, LTR summary. Existing vehicle DTO
  tuple `[prefix, letter, remainder]` / `plaque_type` refs are mapped to/from plate views
  without changing the stored shape.
- `front/src/utils/review-export.ts`: builds printable HTML content and the JSON export
  payload (`{ exportedAt, source, report }`), filename-safe naming, no backend act.

### Components and data flow

`/patrol-manager/reports/[id]` wraps the existing case in a new
`ReviewCaseEditor` only when the viewer is a reviewer and the case is editable. Org panels
and org-leader detail surfaces remain read-only.

`ReviewCaseEditor` owns:

- `baseline` = the fetched `ReportDetailDoc`; `draft` = a shallow-cloned editable model;
- `dirty` / `patch` from `buildReviewPatch`;
- save flow: validate changed inputs → confirm dialog showing `reviewDiff` → call
  `reviewUpdate` action with `expectedUpdatedAt: baseline.updatedAt` → on success
  `onRefresh()` refetches and resets baseline; on error keep the draft and show the
  Persian error, allowing retry; double-click guard (`saving`);
- cancel edits resets draft to baseline after confirmation; closing the confirm dialog
  keeps the draft (TC-013);
- compare dialog (FR-014) reuses `reviewDiff(baseline, draft)`; it is labelled as
  comparison with the last saved console version, since the model stores no officer
  submission snapshot;
- decision gating passed to `ReviewActions`: approve/complete are disabled while dirty
  (BR-013) with a «ابتدا تغییرات را ذخیره کنید» notice; return offers save-then-return
  when dirty; `ReviewActions` gets props `dirty`, `onSaveFirst`, `disabledReason` and
  keeps its existing source dispatch;
- complete dialog for accident shows the unavailable-sketch notice (FR-018 limitation).

Editable views reuse the existing report cards by adding an optional `edit` controller:

- `BasicFieldsEditor` — occurrence date/time, travel direction, lane, accident
  details/environment refs (via `RefSelect` and answer-loader lookups where existing),
  police block, officer description, location pair + map click, kilometer/meter;
  type/report-kind controls only where an existing stored field maps; unsupported spec
  controls show a short notice.
- `VehicleEditor` — cards reusing `VehicleSection` layout: add/remove vehicle, edit
  existing DTO fields, nested passengers, driver fields, `PlateInput`, plate/insurance
  image ids; removing a vehicle warns and removes its passengers; driver not separately
  removable (BR-017).
- `PeopleEditor` — pedestrians (`pedestrian_dtos`, visible only for the stored collision
  type where that data exists) and `people_dtos` cards; add/remove with confirmation where
  required; `createsHazard`-style flags preserved on damage cards.
- `DamageEditor` — `facility_damage_dtos` cards (existing fields only); add/remove with
  confirm; no invented line/unit fields beyond what the DTO holds.
- `AttachmentEditor` — wraps `AttachmentGallery`: multi-file upload through
  `file.uploadFile`, staged list until save, unlink (replace `attachmentsIds`), single
  download/preview; no ZIP. Unsupported deletion/version semantics show a notice.
- `ReviewExportBar` — print (browser print of a white printable layout on the saved
  version) and JSON download; never includes unsaved draft (FR-022).

Read-only branches for unsupported controls use a small `UnavailableNote` in the patrol
`Notice` style, so a reviewer sees why a spec control is absent instead of a dead button.

### Server actions

Add `front/src/app/actions/accident/reviewUpdate.ts` and
`front/src/app/actions/incident_report/reviewUpdate.ts` following existing action and
projection conventions. The legacy `front/src/app/actions/accident/update.ts` stub is not
reused.

## Spec coverage and limitations

| Item | Phase 2 outcome |
| --- | --- |
| FR-007 location edit | Editable lat/lng pair + map click in `under_review`; cancel restores; validated server-side |
| FR-008 type/base | Existing base/accident fields editable in `under_review`; incident-report form type and answer tree read-only |
| FR-009 vehicles/people | Existing DTO arrays editable in `under_review`; added/removed via array replacement; passenger/vehicle linkage follows DTO structure |
| FR-010 plate | Full ch. 12 plate input over existing plate tuple/refs; existing storage shape unchanged |
| FR-011 damage/components | Existing `facility_damage_dtos` cards editable; no damage-line/component rows exist in the model |
| FR-012 upload/download | Multi-file upload, staged save, unlink, preview/download; no logical delete/original version, no ZIP |
| FR-013 save changes | Dirty patch, confirm-save diff, conflict guard, retry, single-flight save |
| FR-014 compare | Compare against last saved console version; officer submission snapshots not stored |
| FR-016 reject | Unavailable (no model status/action); action bar notice |
| FR-018 complete/sketch | Existing complete action; sketch fields/gate unavailable in model; notice |
| FR-022 print/JSON | Saved-version print layout and JSON download |

## Verification

- Backend: new `back/test/review-edit-test.ts` against the real Mongo test DB covering both
  models: editor role/scope, not-found vs forbidden, field lock in every status, office
  lock after completion, unknown/read-only keys refused, empty patch refused, conflict on
  stale `updatedAt`, relation replacement and attachment link/unlink, `form_definition_id`
  and lifecycle fields immutable.
- Frontend pure tests: `.workbuddy-ai/tools/review-edit-test.py` + `.test.mjs` compiling
  `review-edit.ts`, `plate.ts`, `review-export.ts` and asserting patch/diff, lock gating,
  coordinate/km/plate validation, digit normalization, leading zeros, type-change clear,
  JSON export shape.
- Existing gates: `deno check mod.ts`; `oversight-list-test.ts`;
  `oversight-review-bulk-test.ts`; `python3 .workbuddy-ai/tools/audit-frontend-actions.py`;
  `python3 .workbuddy-ai/tools/panel-routing-test.py`; `python3
  .workbuddy-ai/tools/review-center-test.py`; `tsc --noEmit`; `next lint`;
  `git diff -- back/models` empty; regenerate and copy `selectInp.ts` after act changes.
