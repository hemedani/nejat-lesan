# Nejat Freeway App Alignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the mobile app's accident and standalone road-equipment-damage forms, validation, equipment catalog, review flow, and demo seed into alignment with the Nejat freeway specification without changing backend data models.

**Architecture:** The shared `@forms` engine stays the single evaluator for visibility, requiredness, option resolution, validation, and cascades. We make additive, backward-compatible schema extensions for confirm-before-clear, conditional minimum rows, catalog-driven component options, review-page rendering, and damage-card presentation. The accident definition and a new standalone road-damage definition are rewritten in `shared/form-engine`; mobile renders the same definitions with a small number of presentation hooks; the demo seed activates the same road-damage definition. No backend model changes are required because standalone damage is an organization-authored `incident_report` form and keeps using the existing form-resolution/submission path.

**Tech Stack:** Expo SDK 57, React 19, React Native 0.86, Expo Router, TypeScript, Vitest (mobile node environment), Deno (backend and shared engine), `@forms` shared dependency-free engine.

**Spec:** `/Users/syd/work/madani/nejat/lesan/qa_docs/app-and-patrol-dash/Nejat_Freeway_App_SPEC.md` and its handoff bundle under `Nejat_Developer_Handoff/` (`Field_Catalog.json`, `Equipment_Catalog.json`, `Data_Model.json`, `04_Business_Rules.md`, `10_Acceptance_Tests.md`, `11_Traceability_Matrix.md`).

## Global Constraints

- All user-facing copy is Persian and RTL. Option order, labels, defaults, error text, and button labels come from the spec, not from memory.
- Do not modify the reference prototype HTML under `qa_docs/app-and-patrol-dash/Nejat_Developer_Handoff/`.
- Never change backend data models in this plan. If a requirement cannot be met with the existing `accident` / `incident_report` / `form_definition` models, record it under “Open issues and deliberate simplifications” instead of adding fields.
- The shared engine is dependency-free and type-only in `types.ts`; keep it importable by Deno, Next.js, and Metro. Never import React, Expo, or backend modules into it.
- Mobile must remain offline-first: definitions use literal or catalog options only; no network is needed to render or validate a cached/bundled form.
- Do not add dependencies. Use existing UI components and Vitest/Deno test tooling.
- Keep `shared/form-engine` and mobile answer semantics identical: the backend runs the same `validateForm`.
- Do not log request bodies, tokens, passwords, national IDs, or media contents.
- Preserve unknown answer keys on draft merge; do not drop fields a build does not render.
- Keep option values as exact spec keys (e.g. `property`, `vehicle_pedestrian`, `outbound`, `hit_and_run`). Persian text belongs in `label`, never in `value`.
- Existing commits are user-owned; do not commit unless the user explicitly asks after implementation.

## Review Focus

These are the inputs/conditions most likely to be wrong even when the happy path works; every one gets a test in the owning task.

1. **Switching collision to/from a pedestrian collision**: people answers and their attachments must be cleared only after confirmation, and cancel must retain them; moving between two pedestrian collisions must not clear them, while moving to a non-pedestrian collision in a draft with existing people must still offer confirmation.
2. **Damage interactions**: changing equipment type or damage answer with existing cards must confirm before clearing and keep every row/answer/attachment on cancel; deleting the auto-created first standalone damage card must not recreate it on revisit/restart, and removing all rows must still block submission.
3. **Incomplete decimal and pasted numeric values**: `"0"`, `"0.00"`, `".5"`, `"001.50"`, Persian/Arabic digits, and pasted text must validate exactly as the spec says; an active incomplete component row must block final submit while a draft remains saveable.
4. **Legacy drafts from the old seven-phase wizard or previous form version**: unknown keys must survive, old literal values must not be treated as valid new keys, and restored dates/times/location must win over defaults.
5. **Zero-network start with cached/bundled form**: review, catalog options, validation, confirmations, and draft persistence must work without a form fetch.

---

## File Structure

**New shared files**

| File | Responsibility |
| --- | --- |
| `shared/form-engine/src/equipment-catalog.ts` | Frozen catalog data/types for the 8 units, 16 equipment types, and 88 components, plus lookup helpers. Data only; no React or I/O. |
| `shared/form-engine/src/road-damage-form.ts` | The four-page standalone road-equipment-damage `FormDefinition`. |
| `shared/form-engine/test/equipment-catalog-test.ts` | Counts, ordering, unique ids, unit/component consistency. |
| `shared/form-engine/test/road-damage-form-test.ts` | Standalone page keys, origin, auto-add metadata, attachments requirement, catalog options. |

**Key modified shared files**

- `shared/form-engine/src/types.ts`: additive optional node/source metadata.
- `shared/form-engine/src/conditions.ts`: resolve catalog component options from sibling type.
- `shared/form-engine/src/validate.ts`: `requiredMessage`, conditional `minItemsWhen`, catalog option membership.
- `shared/form-engine/src/qa-accident-form.ts`: exact spec option keys/labels/order, conditional people, damage rules, confirmation metadata.
- `shared/form-engine/src/index.ts`: export catalog and standalone definition.
- `shared/form-engine/test/qa-accident-form-test.ts` and related tests: new vocabulary and rules.

**Key modified mobile files**

- `mobile/src/domain/form-state.ts`: `seedAutoAddedRows`, confirmation helper, review summariser, answer formatting.
- `mobile/src/components/form/form-node.tsx`: confirmation guard, catalog meta/unit hint, `equipment_damage` card hook.
- `mobile/src/components/form/damage-card.tsx` (new): table-like component rows for standalone damage.
- `mobile/src/components/form/review-summary.tsx` (new): review summaries with edit links.
- `mobile/src/app/incident/form.tsx`: auto-add seeding, review-page UI, edit jump.
- Existing tests under `mobile/src/domain/*.test.ts` and new focused tests for helpers.

**Backend seed-only change**

- `back/src/user/seedDemoOrganization/forms.ts`: replace the hand-written road-damage definition with `roadDamageFormDefinition`.
- `back/test/` seed tests updated only for the new form payload; no model or action changes.

---

### Task 1: Shared equipment catalog

**Files:**
- Create: `shared/form-engine/src/equipment-catalog.ts`
- Create: `shared/form-engine/test/equipment-catalog-test.ts`
- Modify: `shared/form-engine/src/index.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  ```ts
  export type EquipmentUnitId = "item" | "branch" | "set" | "m" | "m2" | "m3" | "kg" | "custom";
  export type EquipmentUnit = { unit_id: EquipmentUnitId; label: string; sort_order: number };
  export type EquipmentComponent = {
    component_id: string;
    label: string;
    unit_id: EquipmentUnitId | null;
    sort_order: number;
    requires_custom_label: boolean;
  };
  export type EquipmentType = {
    equipment_type_id: string;
    label: string;
    sort_order: number;
    components: EquipmentComponent[];
  };
  export const EQUIPMENT_UNITS: readonly EquipmentUnit[];
  export const EQUIPMENT_TYPES: readonly EquipmentType[];
  export const EQUIPMENT_COMPONENT_COUNT: number;
  export const equipmentTypeById(id: string): EquipmentType | undefined;
  export const equipmentComponentById(id: string): { type: EquipmentType; component: EquipmentComponent } | undefined;
  export const equipmentUnitById(id: string): EquipmentUnit | undefined;
  ```

- [ ] **Step 1: Write the failing catalog test**

Assert: 8 units in order `item, branch, set, m, m2, m3, kg, custom` with labels from `Equipment_Catalog.json`; 16 equipment types in catalog order from `guardrail` through `other`; 88 total components; every `component_id` unique; every non-custom component has a non-null valid `unit_id`; every `requires_custom_label` component has `unit_id === null` or `"custom"`; lookups return the exact row and `undefined` for unknown ids.

- [ ] **Step 2: Run the test to verify it fails**

Run: `deno test -A test/equipment-catalog-test.ts` in `shared/form-engine`.
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement the catalog**

Copy exact ids, labels, ordering, units, and `requires_custom_label` values from `qa_docs/app-and-patrol-dash/Nejat_Developer_Handoff/Equipment_Catalog.json` into typed frozen arrays. Export from `index.ts`.

- [ ] **Step 4: Run the catalog test and type check**

Run: `deno test -A test/equipment-catalog-test.ts && deno check src/index.ts`.
Expected: PASS and no type errors.

---

### Task 2: Additive engine metadata for confirmations, conditional rows, catalog options, and review

**Files:**
- Modify: `shared/form-engine/src/types.ts`, `conditions.ts`, `validate.ts`, `index.ts`
- Modify: `shared/form-engine/test/rules-test.ts`, `validation-test.ts` (or add `metadata-test.ts`)
- Test: new focused cases in `shared/form-engine/test/`

**Interfaces:**
- `FieldNode` gains:
  ```ts
  confirmOnChange?: { title: string; message: string; confirmLabel: string };
  requiredMessage?: string;
  clearOnChangeWhen?: Array<{ paths: string[]; when: Rule }>;
  ```
- `RepeatableNode` gains:
  ```ts
  minItemsWhen?: Rule;
  autoAddFirst?: boolean;
  ui?: "default" | "equipment_damage";
  ```
- `PageNode` gains `ui?: "form" | "review"`.
- `OptionItem` gains `unitId?: string` (kept as a plain string because `types.ts` is import-free).
- `OptionSource` gains `{ kind: "catalog_components"; typePath: string }`.
- `clearOnChangeWhen` is applied by `applyCascades` after writing the new value: each entry's `when` rule is evaluated against the tree containing the new value, and only the listed paths (anchored to the changed row prefix, transitively) are cleared when it is true.
- `validateRepeatable` evaluates `minItemsWhen` against the current answers/scope; when false, `minItems` is treated as 0.
- Required missing field message uses `requiredMessage` when present, otherwise existing `optionalHint`/default behavior.
- `resolveOptions` for `catalog_components` reads the sibling `typePath` from the current scope and returns that equipment type's components as `OptionItem` values with labels and `unitId` (custom component gets `unitId: "custom"` only when its unit is null and it requires a custom label).

- [ ] **Step 1: Write failing tests**

Cover:
1. `minItemsWhen: { op: "eq", path: "collision", value: "bicycle_pedestrian" }` allows zero rows for that collision and requires one for `vehicle_vehicle`; same rule inside a parent row uses the row scope.
2. `requiredMessage` appears when a required field is empty and does not change optional fields.
3. `resolveOptions` with `catalog_components` returns `guardrail` components when sibling `equipmentType` is `guardrail`, returns empty when unset, and returns no options for unknown type; order matches catalog.
4. Existing literal/reference/static/dynamic option behavior is unchanged.
5. Metadata fields (`confirmOnChange`, `autoAddFirst`, `ui`) do not change validation or visibility.
6. Conditional cascades: changing `collision` from `vehicle_pedestrian` to `bicycle_pedestrian` with `clearOnChangeWhen` does not clear `pedestrians`; changing to `rollover` does; the rule is scoped to the row when the changed field is inside a repeatable.
7. Existing tests still pass.

- [ ] **Step 2: Run tests to verify failure**

Run: `deno test -A test/` in `shared/form-engine`.
Expected: new tests FAIL (unknown fields/source not handled); existing tests pass.

- [ ] **Step 3: Implement schema + conditions + validation changes**

Update `types.ts` invariants only; implement catalog lookup in `conditions.ts`; thread answers/scope into `validateRepeatable` so `minItemsWhen` can be evaluated; use `requiredMessage` in `validate.ts`. Export any new public helpers/types from `index.ts`.

- [ ] **Step 4: Run shared engine checks**

Run: `deno test -A test/ && deno check src/index.ts && deno fmt --check src/ test/`.
Expected: all pass.

---

### Task 3: Rewrite the accident definition to exact spec vocabulary and rules

**Files:**
- Modify: `shared/form-engine/src/qa-accident-form.ts`
- Modify: `shared/form-engine/test/qa-accident-form-test.ts`
- Modify: `mobile/src/domain/qa-accident-form.test.ts` (any assertions tied to old values)
- Modify: `mobile/src/domain/form-engine.parity.test.ts` if expectations change
- Modify: `mobile/src/domain/default-accident-form.ts` and `default-accident-form.test.ts` (bump bundled version)

**Interfaces:**
- Consumes: Task 2 metadata and Task 1 catalog (if damage options use catalog; otherwise literal list).
- Produces: `qaAccidentFormDefinition` with page keys `location`, `basics`, `accidentDetails`, `environment`, `vehiclesPage`, `people`, `facilityDamage`, `review`; exact option values/labels/order from spec lines 2681–2848.

Key definition changes:
- Options use value keys + Persian labels: directions 4 (`outbound`, `inbound`, `mahshahr_to_bandar_imam`, `bandar_imam_to_mahshahr`), lanes 4 (`right_shoulder`, `lane_1`, `lane_2`, `median_shoulder`), severity 3 (`property`, `injury`, `fatal`), collisions 20, lights 5, weather 8, vehicles 11, plates 6, cargo 6, mobility 3, driver presence 4, person health 4, gender 3, yes/no 2.
- `people` page `visibleWhen`: collision in `["vehicle_pedestrian", "bicycle_pedestrian", "motorcycle_pedestrian", "pedestrian_fall"]`. The four approved collision ids are the pedestrian-involving ones. `people` is never shown for other collisions.
- `vehicles` repeatable `minItems: 1` plus `minItemsWhen`: no minimum for `bicycle_pedestrian` and `pedestrian_fall`; one otherwise.
- `collision` uses `confirmOnChange` with spec copy from `CAP-010`, and `clearOnChangeWhen` clears `"pedestrians"` only when the new collision is outside the four approved pedestrian collisions; the confirmation UI is implemented in Task 5.
- `hasDamage` required yes/no; when `no`, `clearOnChangeWhen` clears `"damages"` and `confirmOnChange` uses spec copy; `damages` visible only for `yes` and `minItems: 1` while visible.
- Damage card fields: equipment type from catalog options (using `catalog_components` for components if used), component rows, quantity positive decimal, action `repair|replace`, custom label when required, description, photos. For the accident form, use catalog equipment types and the same component source as standalone; no auto-first card.
- Cargo visible only for `pickup`, `light_truck`, `truck`, `trailer`, `hazmat_tanker`; mandatory when visible.
- Driver documents yes/no logic: `yes` shows required file field; `no` with existing files uses confirmation metadata and clears them.
- Date/time default `now`, required; location page direction + lane required, captured `incident_coords` required.
- Keep existing wording changes already made for two carriageways, two cyclists, no driver health, and no traffic/emergency page unless they conflict with the exact spec option lists; where they conflict, spec option list wins.
- Bump `DEFAULT_ACCIDENT_FORM_VERSION` from `2` to `3` in `mobile/src/domain/default-accident-form.ts` and update its test, because every option value vocabulary changed; a v2 draft with old literal values must be distinguishable from a current draft, while unknown keys remain preserved.

- [ ] **Step 1: Write failing definition tests**

Assert:
1. Page keys/order and page titles per spec chapter 6.
2. Each option array's exact values and order for directions, lanes, severity, collisions, lights, weather, vehicles, plates, cargo, mobility, driver, person, gender, yes/no.
3. `people` visibility across all 20 collision ids: true only for the four approved ids.
4. Vehicles min rule: zero rows valid for `bicycle_pedestrian`/`pedestrian_fall`, invalid for others.
5. `hasDamage`: no damages required when `no`; one required when `yes`; confirm metadata exists on answer change.
6. Damage confirm/cascade metadata present on equipment type/answer fields.
7. Bundled default payload reports version `3`; v2-era literal answers are rejected by option membership rather than silently accepted as new keys.
8. Existing parity tests updated to new values and passing.

- [ ] **Step 2: Run tests to verify failure**

Run: `deno test -A test/qa-accident-form-test.ts` in `shared/form-engine`.
Expected: FAIL on old option literals/rules.

- [ ] **Step 3: Rewrite the definition**

Use compact helper arrays that pair `[value, label, tone?]` so order and labels stay readable. Keep every rule declarative. Do not invent backend bindings for literal choices; leave dynamic-answer storage as today.

- [ ] **Step 4: Run shared engine and mobile form tests**

Run:
- `deno test -A test/` in `shared/form-engine`
- `pnpm test src/domain/qa-accident-form.test.ts src/domain/form-engine.parity.test.ts` in `mobile`
Expected: pass.

---

### Task 4: Standalone road-damage definition and demo seed alignment

**Files:**
- Create: `shared/form-engine/src/road-damage-form.ts`
- Create: `shared/form-engine/test/road-damage-form-test.ts`
- Modify: `shared/form-engine/src/index.ts`
- Modify: `back/src/user/seedDemoOrganization/forms.ts`
- Modify: `back/test/seed-demo-organization-test.ts` (and any fixture assertions that inspect the road-damage definition)

**Interfaces:**
- Consumes: Task 1 catalog, Task 2 metadata, catalog options.
- Produces:
  ```ts
  export const roadDamageFormDefinition: FormDefinition;
  ```
  with pages `location`, `basics`, `damage`, `review` (in that order).

Definition shape:
- `location`: direction, lane, `location` capture; direction/lane required, location required. Labels/copy from spec chapter 7 and UI-10.
- `basics`: `date_of_accident` (`now`, required), `time_of_accident` (`now`, required), optional notes.
- `damage`:
  - `origin` select/choice required with exact `origins`: `hit_and_run` «برخورد و فرار», `theft_vandalism` «سرقت یا تخریب».
  - `damages` repeatable with `autoAddFirst: true`, `minItems: 1`, `ui: "equipment_damage"`, children: `equipmentType` (catalog types, required, confirm on change + clear components/photos), `components` repeatable (`minItems: 1`, component source `catalog_components` bound to sibling `equipmentType`, each row: `component` required, `quantity` required number positive, `action` required `repair|replace`, `customLabel`/`customUnit` visible+required per component metadata), `description` optional textarea, `photos` optional file.
- `review`: `ui: "review"`, final notes optional, `attachments` file **required** with `requiredMessage`: `بارگذاری صورت‌جلسه کلانتری الزامی است. لطفاً ابتدا مستند مربوطه را بارگذاری کنید.` (exact spec text; quoted as given in spec), plus a `validation.warnings` rule `{ op: "empty", path: "attachments" }` carrying the same text so review body and field error both show it as in the prototype. No accident-only fields anywhere in this definition.

- [ ] **Step 1: Write failing standalone-definition tests**

Assert:
1. Four page keys/order and no accident-only page/field keys.
2. `origin` has exactly the two values/order and is required on `damage`.
3. `damages` has `autoAddFirst`, `minItems: 1`, `ui: "equipment_damage"`.
4. Empty answers fail `origin`, minimum damage row, and final attachment with the exact police-minutes message; an answer with a normal file metadata entry satisfies the attachment requirement.
5. `components` options for `equipmentType: "guardrail"` are the guardrail catalog components in order; selecting a component not in the catalog fails validation.
6. Quantity validation: `0`, `0.00`, negative, and non-numeric fail; `0.5`, `1`, `001.50`, Persian/Arabic digits pass as spec allows; incomplete raw prefix is persistable (no save-time validator) but fails final validation.
7. Incomplete active component row (missing quantity/action/custom label) blocks final validation; zero rows blocks.
8. Accident definition is unaffected and has no origin requirement.

- [ ] **Step 2: Run to verify failure**

Run: `deno test -A test/road-damage-form-test.ts` in `shared/form-engine`.
Expected: FAIL because module/definition is missing.

- [ ] **Step 3: Implement definition and swap demo seed**

Create `roadDamageFormDefinition` with exact Persian copy. In `back/src/user/seedDemoOrganization/forms.ts`, import it and set `roadDamageSeedForm().definition = roadDamageFormDefinition` (keep the seed form metadata name/description/icon/kind). Remove the old hand-written damage definition. No model/validator changes.

- [ ] **Step 4: Run shared and backend seed checks**

Run:
- `deno test -A test/road-damage-form-test.ts test/qa-accident-form-test.ts` in `shared/form-engine`
- `deno test -A test/seed-demo-organization-test.ts` (and cleanup test) in `back`
Expected: pass with no model changes.

---

### Task 5: Mobile confirmation, auto-add, catalog rendering, and review summaries

**Files:**
- Modify: `mobile/src/domain/form-state.ts`
- Create: `mobile/src/domain/form-ui-helpers.test.ts` (or extend `form-state.test.ts`)
- Modify: `mobile/src/components/form/form-node.tsx`
- Create: `mobile/src/components/form/damage-card.tsx`
- Create: `mobile/src/components/form/review-summary.tsx`
- Modify: `mobile/src/app/incident/form.tsx`
- Modify: `mobile/src/domain/form-state.test.ts`

**Interfaces:**
- `seedAutoAddedRows(definition, answers, seededKeys, visibleKeys): { answers: AnswerTree; seededKeys: string[] }` adds one empty row for visible top-level repeatables with `autoAddFirst` and key not in `seededKeys`, respecting `maxItems`; returns unchanged tree/keys otherwise.
- `shouldConfirmChange(node, answers, scope, next): boolean` true when `node.confirmOnChange` exists, the value actually changes, and at least one path in `clearOnChange` or a matching `clearOnChangeWhen` entry has non-empty data to lose; no confirmation when unchanged or nothing is cleared.
- `buildReviewSummaries(definition, answers): Array<{ pageKey; sections: Array<{ key; title; rows: Array<{ nodeKey; label; value }> }> }>` skips hidden nodes/pages and formats option labels (not raw keys) plus repeatable counts/instances.
- `DamageCard` UI renders an equipment damage repeatable with table-like component rows, catalog unit label from `unitId`, action chips, custom inputs when visible, and existing add/remove behavior.
- `ReviewSummary` renders summaries plus an «ویرایش» button that jumps to the source page; review page then renders its normal final fields.

Behaviours:
- `FormNode` on a field with `confirmOnChange` and changed value: show `Alert.alert` with metadata title/message/confirmLabel and «انصراف». Cancel performs no write and preserves all answers; confirm calls the existing write (which applies `clearOnChange`). Non-destructive changes still use the same confirmation metadata only when declared.
- For repeatable `ui: "equipment_damage"`, delegate row rendering to `DamageCard`; all validation/visibility still comes from shared engine.
- Catalog component options render with the unit label next to quantity/component where available.
- In `form.tsx`, when a definition is ready and a visible `autoAddFirst` repeatable has not been seeded, call `seedAutoAddedRows` and persist `seededKeys` in draft data (`form_auto_seeded`) so deleting the first row never auto-recreates it on revisit/restart. Seed before first save and after resume; do not seed for hidden pages/repeatables.
- Review page (`page.ui === "review"`): render `ReviewSummary` and add an edit button per page; pressing edit calls `setPageIndex` to the source page. Keep the existing final fields and submit behavior.

- [ ] **Step 1: Write failing pure helper tests**

Tests:
1. `shouldConfirmChange`: confirm for collision change when metadata present and pedestrians exist; no confirm for same value; no confirm when nobody exists; no confirm when metadata absent.
2. `seedAutoAddedRows`: adds first row once, records key; second call no-op; hidden repeatable no-op; existing rows no-op; maxItems 0 no-op.
3. `buildReviewSummaries`: hidden collisions/people absent; option keys rendered as Persian labels; repeatable count and row values included; unknown values preserved as text; no mutation.
4. Persisted draft with `form_auto_seeded: ["damages"]` and zero rows stays zero on reopen.

- [ ] **Step 2: Run tests to verify failure**

Run: `pnpm test src/domain/form-state.test.ts src/domain/form-ui-helpers.test.ts` in `mobile`.
Expected: new tests FAIL.

- [ ] **Step 3: Implement helpers and UI**

Implement pure helpers first, then wire `form-node.tsx`, `damage-card.tsx`, `review-summary.tsx`, and `form.tsx`. Use existing `Alert` from React Native and existing theme/components. Keep screen thin: no new domain rules in components.

- [ ] **Step 4: Run mobile tests and type check**

Run: `pnpm test src/domain/form-state.test.ts src/domain/form-ui-helpers.test.ts && pnpm exec tsc --noEmit`.
Expected: pass.

- [ ] **Step 5: Manual device checks (record results in completion report)**

On a real/simulator device with cached form and airplane mode:
- Accident: change collision into/out of pedestrian collision, both cancel and confirm; confirm people/attachments clear, cancel keeps them; people step appears/disappears.
- Damage answer no/yes confirm and cancel; equipment type change confirm clears component rows only on confirm.
- Standalone damage: first entry creates exactly one card; delete it, navigate away/back and force-close/reopen; it does not reappear; submit blocked until row and police-minutes attachment complete.
- Review: summaries show Persian labels and edit buttons jump back without losing answers.

---

### Task 6: Final verification and documentation of simplifications

**Files:**
- Read/verify: all changed files from Tasks 1–5
- Update only if needed: `mobile/docs/TODO.md` or plan completion notes (do not create unsolicited docs)

- [ ] **Step 1: Run full automated checks**

Run:
- `cd shared/form-engine && deno test -A test/ && deno check src/index.ts && deno fmt --check src/ test/`
- `cd mobile && pnpm test && pnpm exec tsc --noEmit && pnpm lint`
- `cd back && deno test -A test/seed-demo-organization-test.ts test/cleanup-demo-seed-test.ts` (or project's targeted seed tests)
Expected: all green. Fix failures rather than skipping.

- [ ] **Step 2: Requirement traceability check**

Map implemented items to spec IDs and include in the completion response: `REQ-007` (direction/lane), `REQ-008` (Jalali time), `REQ-009` (severity/collision), `REQ-010` (four pedestrian collisions), `REQ-011` (environment), `REQ-012`–`REQ-024` (vehicle/plate/person vocabulary and rules), `REQ-025` (damage yes/no), `REQ-026`–`REQ-034` (standalone origin, first card, catalog rows, quantities/actions, attachments, review), `TC-*` corresponding to those. Note any spec requirements not implemented below.

- [ ] **Step 3: Confirm no backend model change**

Verify `git diff -- back/models back/src` contains no schema/model changes; only `back/src/user/seedDemoOrganization/forms.ts` definition payload and related tests changed. If accidental model changes appear, revert them before reporting.

---

## Open issues and deliberate simplifications

These are explicit product/contract gaps to report, not silently invented behavior:

- **OI-01 / GAP-005 — police-minutes document role:** the generic `file` requirement checks that at least one attachment exists; it does not inspect MIME/content or a document role. The user must decide whether a later backend field/role is required. The exact warning/error copy is implemented.
- **OI-02 duplicate warning:** the same police-minutes message can appear both in the review body and field error area, matching the prototype's known duplication; product must decide whether to deduplicate.
- **OI-03 map/GPS sources:** this plan does not add new real map/GPS providers or tolerance logic; it preserves existing map behavior and uses the captured location field.
- **OI-04 production shift/vehicle/account data:** untouched; demo/test data remains as-is.
- **OI-05/OI-06 autosave/queue persistence:** existing draft/queue persistence is reused; no new queue limits or failure policy is invented. `form_auto_seeded` is persisted with the draft so deletion is honored across restart.
- **OI-07 legacy temporary plate migration:** existing plate normalization/cascade is preserved; no new migration for old free-form plate strings is added beyond what edge-case tests cover.
- **OI-08 related-vehicle/damage description:** related-vehicle binding is not added to damage cards (prototype hides it in current configuration); description remains optional as specified.
- **OI-09 `base.origin` / `related_report_id` residue:** not added; standalone origin is the explicit `origin` damage field, and no unrelated report reference is invented.
- **Backend system form:** full standalone damage is available as an organization-authored/active `incident_report` form (the demo seed supplies it). An organization with no authored forms still falls back to the existing built-in `simple` road flow. Adding a backend-seeded universal system form would be a backend/product decision outside this mobile plan.
- **Table presentation:** equipment components are rendered as a repeatable table-like card, not an HTML table; the data and validation are equivalent.
- **No backend model changes:** equipment component detail is stored in form answers/dynamic answers on the existing `incident_report` surface; no new `equipment_damage_dtos` or `accident.incident_payload` fields are added.
