# Manual Reference Options for Dynamic Forms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a reference field in a dynamic form offer authored manual options alongside its linked model's records, and materialize/deduplicate those manual choices into real model records when a report is submitted.

**Architecture:** Extend the shared `OptionSource` reference variant with `manualItems` (temporary 24-hex values), merge model + manual options in every renderer, validate manual items at definition activation, and run one backend helper before report insert/review-save that creates missing catalog rows, deduplicates by normalized name, and rewrites temporary values to real `_id`s in the submitted payload.

**Tech Stack:** TypeScript, Deno + Lesan + MongoDB acts (`back`), shared `@forms` Deno library, Next.js 15 / React 19 (`front`), Expo React Native + Vitest (`mobile`).

**Spec:** `docs/superpowers/specs/2026-12-29-form-reference-manual-options-design.md`

## Global Constraints

- Read and follow `back/AGENTS.md` before editing `back/`, and `front/AGENTS.md` before editing `front/`. Read `mobile/AGENTS.md` before editing `mobile/`.
- Do not add new dependencies.
- Every user-facing string is Persian/RTL. Backend throws Persian errors; frontend errors go through existing helpers.
- Manual option values are lowercase 24-hex strings (`/^[a-f0-9]{24}$/`) generated in the builder.
- Only models in `MANUAL_OPTION_MODEL_NAMES` may receive manual options.
- Do not change existing `allowedIds` semantics; whitelists remain stripped from client payloads and respected in option lists.
- Do not write to a linked model when a form definition is added/updated/activated; materialization happens only during report submission/review save.
- Do not commit unless the user explicitly asks; this plan has no commit steps.
- Backend formatting follows `back/deno.json`: tabs, 80 columns. Shared engine follows `shared/form-engine/deno.json`: tabs, 80 columns.
- DB-backed Deno tests (`back/test/*`) require local MongoDB and run one test file at a time.

## Review Focus

- **Manual option duplicates an existing record:** choosing the manual item must resolve to the existing row's `_id` (no duplicate inserted), and display must show one option, preferring the model record.
- **Persian normalization in dedupe:** names differing only by Arabic `ي`/`ك`, ZWNJ, or extra spaces must be treated as the same catalog row.
- **Empty catalog model with manual options:** activation must succeed when the reference model has zero records but the field declares manual items.
- **Temp ids in bound payloads and snapshots:** temp ids in `form_answers`, top-level bound relation keys, and `dynamic_answers` must all become real `_id`s before storage.
- **Unsupported manual model:** `city`, `road`, `traffic_zone`, etc. (models requiring geometry/population/parent relations) must reject manual items at definition validation and must not show the manual editor.

---

### Task 1: Shared engine manual reference options

**Files:**
- Create: `shared/form-engine/src/option-labels.ts`
- Modify: `shared/form-engine/src/types.ts`
- Modify: `shared/form-engine/src/conditions.ts`
- Modify: `shared/form-engine/src/validate.ts`
- Modify: `shared/form-engine/src/normalize-answers.ts`
- Modify: `shared/form-engine/src/index.ts`
- Test: `shared/form-engine/test/reference-manual-options_test.ts`

**Interfaces:**
- Produces:
  - `lowercase 24-hex` temporary values are plain `OptionItem.value` strings.
  - `OptionSource` reference variant: `{ kind: "reference"; model: string; allowedIds?: string[]; manualItems?: OptionItem[] }`
  - `normalizeOptionLabel(value: string): string` — replaces `ي`→`ی`, `ك`→`ک`, removes ZWNJ/whitespace control characters and all whitespace, lowercases Latin characters.
  - `mergeReferenceOptions(source: Extract<OptionSource, { kind: "reference" }>, modelOptions: OptionItem[]): OptionItem[]` — applies `allowedIds` to model options (empty/absent = all), then appends manual items, deduping by `normalizeOptionLabel(label)` with model options winning and first manual item winning.
  - `resolveOptions` for a reference source returns its `manualItems` when called without model options (still applies `optionsFilter`).

- [ ] **Step 1: Write the failing shared test**

Create `shared/form-engine/test/reference-manual-options_test.ts` with these cases:

```ts
import { assert, assertEquals } from "https://deno.land/std@0.208.0/testing/asserts.ts";
import {
  mergeReferenceOptions,
  normalizeOptionLabel,
  resolveOptions,
  validateForm,
} from "../src/index.ts";
import type { AnswerTree, FormDefinition } from "../src/index.ts";

const MODEL = "collision_type";

Deno.test("mergeReferenceOptions — model first, whitelist filters model only, normalizes duplicates", () => {
  const source = {
    kind: "reference" as const,
    model: MODEL,
    allowedIds: ["64b000000000000000000001"],
    manualItems: [
      { value: "64b000000000000000000010", label: "نوع  برخورد" },
      { value: "64b000000000000000000011", label: "خط  جديد" },
    ],
  };
  const items = mergeReferenceOptions(source, [
    { value: "64b000000000000000000001", label: "نوع برخورد" },
    { value: "64b000000000000000000002", label: "حذف‌شده" },
  ]);
  assertEquals(items.map((item) => item.value), [
    "64b000000000000000000001",
    "64b000000000000000000011",
  ]);
  assertEquals(normalizeOptionLabel("نوع  برخورد"), normalizeOptionLabel("نوع برخورد"));
  assertEquals(normalizeOptionLabel("علي"), normalizeOptionLabel("علی"));
  assertEquals(normalizeOptionLabel("AB"), normalizeOptionLabel("ab"));
});

Deno.test("resolveOptions — reference source falls back to manual items and applies filter", () => {
  const node = {
    options: {
      kind: "reference" as const,
      model: MODEL,
      manualItems: [
        { value: "64b000000000000000000010", label: "دستی یک" },
        { value: "64b000000000000000000011", label: "دستی دو" },
      ],
    },
    optionsFilter: {
      mode: "static" as const,
      values: ["64b000000000000000000011"],
    },
  };
  assertEquals(resolveOptions(node, {}).map((item) => item.label), ["دستی دو"]);
});

Deno.test("validateForm — reference fields accept model ids and manual ids; literal still checks membership", () => {
  const definition: FormDefinition = {
    pages: [{
      key: "p", title: "صفحه", sections: [{
        key: "s", title: "بخش", nodes: [
          {
            kind: "field", key: "ref", type: "reference", label: "مرجع",
            options: {
              kind: "reference", model: MODEL,
              manualItems: [{ value: "64b000000000000000000010", label: "دستی" }],
            },
          },
          {
            kind: "field", key: "lit", type: "select", label: "لیترال",
            options: { kind: "literal", items: [{ value: "a", label: "الف" }] },
          },
        ],
      }],
    }],
  };
  const ok: AnswerTree = { ref: "64b000000000000000000099" };
  assertEquals(validateForm(definition, ok).errors.length, 0);
  const manual: AnswerTree = { ref: "64b000000000000000000010" };
  assertEquals(validateForm(definition, manual).errors.length, 0);
  const bad: AnswerTree = { lit: "unknown" };
  assert(validateForm(definition, bad).errors.length > 0);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `deno test -A test/reference-manual-options_test.ts` in `shared/form-engine`.
Expected: FAIL — `mergeReferenceOptions` / `normalizeOptionLabel` not exported and `manualItems` not typed/handled.

- [ ] **Step 3: Implement**

- Create `option-labels.ts` with `normalizeOptionLabel` (use in `normalize-answers.ts` in place of local `normaliseText` to keep one normalization).
- Add `manualItems?: OptionItem[]` to the reference variant in `types.ts`.
- In `conditions.ts`:
  - import `normalizeOptionLabel`;
  - implement and export `mergeReferenceOptions`;
  - in `baseOptions`, return `source.manualItems ?? []` for `source.kind === "reference"`.
- In `validate.ts`, skip the option-membership block when `field.options?.kind === "reference"`; keep existing literal checks.
- Export `normalizeOptionLabel` and `mergeReferenceOptions` from `index.ts`.

- [ ] **Step 4: Run tests and check**

Run: `deno test -A test/ && deno check src/index.ts` in `shared/form-engine`.
Expected: all tests PASS, check succeeds.

---

### Task 2: Backend definition schema and manual-model validation

**Files:**
- Modify: `back/models/form_definition.ts`
- Modify: `back/src/form_definition/helpers.ts`
- Modify: `back/src/form_definition/getReferenceModels/getReferenceModels.fn.ts` (only if it rebuilds the item object; otherwise leave)
- Test: `back/test/form-definition-schema-test.ts`
- Test: `back/test/form-definition-test.ts`
- Test: `back/test/incident-report-test.ts`

**Interfaces:**
- Consumes: `normalizeOptionLabel` from `@forms`.
- Produces:
  - `MANUAL_OPTION_MODEL_NAMES: readonly string[]` exact list:
    `air_status`, `area_usage`, `body_insurance_co`, `collision_type`, `croquis_type`, `damage_severity`, `driver_status`, `equipment_damage`, `fault_status`, `human_reason`, `incident_severity`, `injury_status`, `light_status`, `max_damage_section`, `motion_direction`, `plaque_type`, `plaque_usage`, `position`, `road_defect`, `road_repair_type`, `road_situation`, `road_surface_condition`, `ruling_type`, `shoulder_status`, `type`, `vehicle_final_status`, `vehicle_reason`, `vehicle_type`.
  - `supportsManualOptions(model: string): boolean`
  - `referenceModelsFor` items become `{ model, hasRecords, count, manualAllowed }`.

- [ ] **Step 1: Write failing backend tests**

Extend `back/test/form-definition-schema-test.ts`:
- a reference `options` with `manualItems: [{ value: "64b000000000000000000010", label: "دستی" }]` validates against `form_content_node_struct`;
- malformed manual item (missing `label`) is rejected.

Add pure (DB-free) test in `back/test/form-definition-test.ts` importing `validateDefinitionStructure`, `checkReferenceModels`, `MANUAL_OPTION_MODEL_NAMES`:
- building a minimal `FormDefinition` with reference field `model: "city"` + `manualItems` throws containing `امکان افزودن گزینه دستی ندارد`;
- reference field `model: "collision_type"` with manual value `"not-an-object-id"` throws;
- duplicate manual value across two fields throws;
- `checkReferenceModels` with fake model `{ countDocument: async () => 0, find: () => ({ sort: () => ({ limit: () => ({ toArray: async () => [] }) }) }) }` returns `[]` when field has manual items, and returns a non-empty error when field has no manual items.

Extend existing `getForPatrol` test in `back/test/form-definition-test.ts` (line ~804):
- add a manual item to the fixture reference field's `options`; after activate + `getForPatrol`, assert returned `form.definition` still contains that `manualItems` entry and still does not contain `allowedIds`.

In `back/test/incident-report-test.ts` reference test (~line 731), assert `road_surface_condition` has `manualAllowed: true` and `city` has `manualAllowed: false`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `deno test -A test/form-definition-schema-test.ts`, then `deno test -A test/form-definition-test.ts` in `back` (with local MongoDB running).
Expected: FAIL on unknown `manualItems` / missing `manualAllowed` / validation behavior.

- [ ] **Step 3: Implement**

- `back/models/form_definition.ts`: add `manualItems: optional(array(form_option_item_struct))` to `form_option_source_struct`.
- `back/src/form_definition/helpers.ts`:
  - export `MANUAL_OPTION_MODEL_NAMES` (as `const ... = [...] as const`) and `supportsManualOptions`.
  - add `manualValues: Set<string>` to the `Collect` state.
  - in `walkNodes`, validate reference option sources with `manualItems?.length`:
    - model must satisfy `supportsManualOptions`, else push `مدل «${model}» امکان افزودن گزینه دستی ندارد.`;
    - each manual item's `value` must match `/^[a-f0-9]{24}$/` and not already exist in `state.manualValues`, else push a clear Persian error;
    - each `label` must be a non-empty string after trim;
    - duplicate normalized labels inside the same field's `manualItems` push `گزینه دستی «${label}» تکراری است.`
  - add helper `referenceModelsWithManualOptions(definition): Set<string>` walking pages/sections/nodes.
  - `checkReferenceModels`: keep existing errors for unsupported model/missing model; for `count === 0`, only push the existing zero-record error when model is not in `referenceModelsWithManualOptions(definition)`.
  - `referenceModelsFor`: add `manualAllowed: supportsManualOptions(model)` to each result item and update its return type.
- Check `getReferenceModels.fn.ts`; if it maps fields explicitly, include `manualAllowed`.

- [ ] **Step 4: Run tests to verify they pass**

Run one file at a time in `back`:
`deno test -A test/form-definition-schema-test.ts`
`deno test -A test/form-definition-test.ts`
`deno test -A test/incident-report-test.ts`
Expected: PASS.

---

### Task 3: Backend shared manual-reference resolver

**Files:**
- Create: `back/src/shared/manualReferenceAnswers.ts`
- Test: `back/test/manual-reference-answers-test.ts`

**Interfaces:**
- Consumes: `normalizeOptionLabel` from `@forms`; `getReferenceModel`, `MANUAL_OPTION_MODEL_NAMES`, `supportsManualOptions` from `../form_definition/helpers.ts`; `* as models` from `../../mod.ts`.
- Produces:
  - `collectManualReferenceChoices(definition: FormDefinition): Map<string, { value: string; model: string; label: string }>`
  - `resolveManualReferences<T>(input: { definition: FormDefinition; payload: T; user: { _id: ObjectId } }): Promise<{ payload: T; replacements: Map<string, string>; created: Array<{ model: string; label: string; _id: string }> }>`

- [ ] **Step 1: Write the failing resolver test**

Create `back/test/manual-reference-answers-test.ts` using `import "./patrol_ops_env.ts";` and a fresh manager/org/user fixture (follow `back/test/review-form-answers-test.ts` setup style). Test:

1. Seed an existing `collision_type` row named `برخورد  موجود` (double space, Arabic `ي` variants in a second seeded row: `برخورد جديد`).
   Build a definition with a reference field `model: "collision_type"` whose `manualItems` include:
   - temp A (label `برخورد تازه` — no existing match, must be created),
   - temp B (label `برخورد موجود` — whitespace differs from the seeded row),
   - temp C (label `برخورد جدید` — seeded row uses Arabic `ي`, must match by normalization).
   Call `resolveManualReferences` with payload:
   ```ts
   {
     collisionTypeId: tempA,
     form_answers: { collisionTypeId: tempA, weather: [tempB, tempC] },
     dynamic_answers: [
       { question_key: "collisionTypeId", model_name: "collision_type", answer_id: tempA },
     ],
   }
   ```
   Assert:
   - returned payload has all temp A/B/C occurrences replaced by real ids (including `form_answers` and `dynamic_answers[0].answer_id`);
   - one new `collision_type` row created with name `برخورد تازه`, `registrer` relation includes the user id;
   - temp B and temp C resolved to their existing row ids (no duplicate rows created);
   - `created.length === 1`; calling again with a fresh temp value labelled `برخورد تازه` creates nothing and resolves to the same id.
2. A payload containing no manual values is returned unchanged with empty `replacements`/`created` and no inserts.
3. A definition with a manual item on `city` throws containing `امکان افزودن گزینه دستی ندارد`.

- [ ] **Step 2: Run test to verify it fails**

Run: `deno test -A test/manual-reference-answers-test.ts` in `back`.
Expected: FAIL — module does not exist.

- [ ] **Step 3: Implement `back/src/shared/manualReferenceAnswers.ts`**

- `collectManualReferenceChoices`: recursively walk `definition.pages[].sections[].nodes[]` (and `children`), for nodes whose `options?.kind === "reference"` map every `manualItems` entry to `{ value, model, label }`.
- In `resolveManualReferences`:
  - collect choices; recursively collect all string values in `payload` that exist in the choices map; if none, return `{ payload, replacements: new Map(), created: [] }`.
  - group used choices by `model`; for each model:
    - if `!supportsManualOptions(model)` throw error `مدل «${model}» امکان افزودن گزینه دستی ندارد.`;
    - get target via `getReferenceModel(models, model)`; if absent throw `مدل «${model}» در دسترس نیست.`;
    - load all `{ _id, name }` rows with `target.find({ filters: {}, projection: { _id: 1, name: 1 } }).toArray()` and build `Map(normalizeOptionLabel(name), _id.toString())` (first wins);
    - for each used choice in definition order: look up normalized label; if found reuse id; otherwise `insertOne({ doc: { name: label, createdAt: new Date(), updatedAt: new Date() }, relations: { registrer: { _ids: user._id } }, projection: { _id: 1 } })`, require `_id`, add to map and `created`;
    - set `replacements.set(choice.value, realId)`.
  - recursively rewrite payload: replace matching strings; for arrays map; for `ObjectId` whose `toString()` matches return `new ObjectId(realId)`; for `Date` return as-is; for plain objects copy keys; preserve other primitives.
  - return rewritten payload cast back to `T`.

- [ ] **Step 4: Run test to verify it passes**

Run: `deno test -A test/manual-reference-answers-test.ts` in `back`.
Expected: PASS.

---

### Task 4: Wire resolver into submit/review paths

**Files:**
- Modify: `back/src/accident/add/add.fn.ts`
- Modify: `back/src/incident_report/add/add.fn.ts`
- Modify: `back/src/shared/reviewFormAnswers.ts`
- Test: `back/test/report-attribution-test.ts`
- Test: `back/test/incident-report-test.ts`
- Test: `back/test/review-form-answers-test.ts`

**Interfaces:**
- Consumes: `resolveManualReferences` from Task 3; `FormDefinition` from `@forms`.

- [ ] **Step 1: Write failing integration tests**

1. In `back/test/report-attribution-test.ts`:
   - Add a manual reference field to the direct-inserted `accidentForm` definition (e.g. key `collisionTypeId`, `type: "reference"`, `options: { kind: "reference", model: "collision_type", manualItems: [{ value: TEMP, label: "برخورد دستی" }] }`, `binding: { kind: "relation", path: "collision_type" }`). Add a second `accident.add` call with `form_answers: { collisionTypeId: TEMP }`, `collisionTypeId: TEMP`, unique `client_report_uuid`, `roadId`, and `get` asking `collision_type: { _id: 1, name: 1 }` and `form_answers`/`dynamic_answers`. Assert:
     - a `collision_type` row named `برخورد دستی` exists;
     - returned `form_answers.collisionTypeId` equals its id string;
     - returned `collision_type._id` equals that id.
   - Add a manual reference field to `incidentForm` definition and submit via `incident_report.add` with `form_answers`/`dynamic_answers` containing a temp value; assert created catalog row and stored report `form_answers`/`dynamic_answers` use the real id.
2. In `back/test/incident-report-test.ts`, add one focused test using existing `addForm`/`activate`/`runAct`: an active `incident_report` form with a manual reference field on `collision_type` (zero existing manual label) submitted with temp id in `form_answers` + bound relation + `dynamic_answers` row; assert row created and stored values rewritten.
3. In `back/test/review-form-answers-test.ts`, add a test using `insertDefinition` with nodes containing a reference field manual item; seed an accident (`seedAccident`) under review; call `accident.reviewUpdateFormAnswers` with the temp id in `answers`; assert `collision_type` row created, stored accident `form_answers` and bound `collision_type` relation hold the real id, and repeated save with same label dedupes without another row.

Run each to confirm failure before implementation:
`deno test -A test/report-attribution-test.ts`
`deno test -A test/incident-report-test.ts`
`deno test -A test/review-form-answers-test.ts`

- [ ] **Step 2: Implement `accident.add` wiring**

In `back/src/accident/add/add.fn.ts`:
- import `resolveManualReferences` and `type FormDefinition`.
- Move the active-form lookup (currently section 1a) to immediately before section 1's destructuring:
  - if `set.form_definition_id`, keep the same filters (`_id`, `status: "active"`, optional patrol `organization._id`) and add `definition: 1` to projection; validate `form_kind`; keep `form_definition_id`/`name`/`icon`/`version`;
  - keep the original error messages.
- After form lookup, if form has a definition, run:
  `const resolved = await resolveManualReferences({ definition: formRecord.definition, payload: set as Record<string, unknown>, user });`
  and use `const requestData = resolved.payload as Record<string, unknown>;` else `requestData = set as Record<string, unknown>;`.
- Destructure section 1 from `requestData` instead of `set`.
- Build `formSnapshot` after destructuring from the already-loaded form (`form_title`, `form_icon`, `form_definition_id`, `form_version: form_version ?? formRecord.version`); delete the old 1a block.

- [ ] **Step 3: Implement `incident_report.add` wiring**

In `back/src/incident_report/add/add.fn.ts`:
- add `definition: 1` to form projection and `definition?: FormDefinition` to the cast.
- after kind check and before `splitRelationIds`, run:
  `const resolved = await resolveManualReferences({ definition: definition.definition ?? { pages: [] }, payload: set as Record<string, unknown>, user });`
  `const resolvedSet = resolved.payload as Record<string, unknown>;`
- call `splitRelationIds(resolvedSet)` instead of `splitRelationIds(set)`.

- [ ] **Step 4: Implement review-save wiring**

In `back/src/shared/reviewFormAnswers.ts`:
- after `validateForm` passes (line ~298), call:
  `const resolved = await resolveManualReferences({ definition, payload: tree, user });`
  `const boundTree = resolved.payload as AnswerTree;`
- use `boundTree` for `buildBindings(definition, boundTree)`, `buildDynamicAnswers(definition, boundTree)`, `updateSet.form_answers = boundTree`, and the date/time instant extraction. Do not use the unresolved `tree` after that point.

- [ ] **Step 5: Run tests to verify they pass**

Run the three files one at a time in `back`:
`deno test -A test/report-attribution-test.ts`
`deno test -A test/incident-report-test.ts`
`deno test -A test/review-form-answers-test.ts`
Expected: PASS.

---

### Task 5: Form builder manual options editor

**Files:**
- Modify: `front/src/app/actions/form_definition/getReferenceModels.ts`
- Modify: `front/src/components/org/forms/FieldEditor.tsx`

**Interfaces:**
- Consumes: `manualAllowed: boolean` from backend `getReferenceModels`; `OptionItem` from `@forms`.
- Produces: builder reference options with optional `manualItems`.

- [ ] **Step 1: Update action type**

In `getReferenceModels.ts`, add `manualAllowed: boolean` to `ReferenceModelInfo` (matching the act response).

- [ ] **Step 2: Implement manual editor in `FieldEditor.tsx`**

- Add `newManualOptionValue()` using `crypto.getRandomValues(new Uint8Array(12))` → 24 lowercase hex chars.
- Add `ManualOptionsEditor({ node, onPatch })`:
  - reads `manualItems` only when `node.options?.kind === "reference"`;
  - writes by patching `options: { ...(node.options), manualItems: next }` (preserving `model` and any `allowedIds`; when empty omit `manualItems` or set `[]`);
  - rows: label input, tone select (`normal`/`warn`/`danger`), delete button;
  - add button appends `{ value: newManualOptionValue(), label: \`گزینه دستی ${items.length + 1}\`, tone: "normal" }`.
- In the reference section:
  - when changing model, reset options to `{ kind: "reference", model: next }` (clears old manual items);
  - render `<ManualOptionsEditor>` only when `selectedModel?.manualAllowed` is true;
  - when not allowed, show muted hint `این مدل گزینه دستی نمی‌پذیرد.`;
  - if `node.options?.kind === "reference"` has non-empty `manualItems` but the chosen model is not allowed, show a warning to remove them / choose another model;
  - zero-record warning condition becomes `selectedModel && !selectedModel.hasRecords && manualItems.length === 0`;
  - update the old copy `گزینه‌ها از همین مدل در سرور خوانده می‌شوند و نباید دستی وارد شوند.` to explain model records are read from the server and manual options are allowed for supported catalogs.
- Update `currentValues(node)` to include `manualItems` values for reference sources (so existing `optionsFilter` value syncing does not drop manual items).

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit` in `front`.
Expected: PASS.

---

### Task 6: Web renderers and report mapping use merged options

**Files:**
- Modify: `front/src/components/org/forms/FormRenderer.tsx`
- Modify: `front/src/services/agent-answers.ts`
- Modify: `front/src/services/report-form-answers.ts`

**Interfaces:**
- Consumes: `mergeReferenceOptions`, `resolveOptions` from `@forms`; `ReferenceOptionMap`.

- [ ] **Step 1: Update `FormRenderer.tsx`**

In `referenceOptionsFor` for `node.options?.kind === "reference"`:
- map `referenceOptions?.[model]` to `OptionItem[]` (`{ value: _id, label: name }`);
- call `mergeReferenceOptions(node.options, mapped)`;
- apply `optionsFilter` by calling `resolveOptions({ ...node, options: { kind: "literal", items: merged } }, answers ?? {}, scope)` instead of returning early.

- [ ] **Step 2: Update `agent-answers.ts`**

In the reference branch (around line 424), build the option items with `mergeReferenceOptions(field.options, mappedModelItems)` and use `new Map(items.map(i => [i.value, i.label]))`; keep existing `formatScalarList` masking for missing labels.

- [ ] **Step 3: Update `report-form-answers.ts`**

In `mapReferenceValue`, build `mergeReferenceOptions(field.options, mappedModelItems)` instead of only `referenceOptions[field.options.model]`; derive `byId` and normalized `byName` from merged items. This maps legacy labels matching a manual item to its temp value, which the backend rewrites on save.

- [ ] **Step 4: Verify**

Run in `front`: `npx tsc --noEmit` then `npm run lint`.
Expected: PASS.

---

### Task 7: Mobile reference option resolution

**Files:**
- Create: `mobile/src/domain/form-options.ts`
- Modify: `mobile/src/components/form/form-node.tsx`
- Test: `mobile/src/domain/form-options.test.ts`

**Interfaces:**
- Produces: `resolveFieldOptionItems(node: ContentNode, answers: AnswerTree, options: Record<string, Array<{ _id: string; name: string }>>, scope: AnswerValue[]): OptionItem[]`
  - boolean with no `options` → `بله`/`خیر`;
  - reference → `mergeReferenceOptions(node.options, modelOptions mapped)` then `resolveOptions` on a literal node with the merged items (keeps `optionsFilter`);
  - otherwise → `resolveOptions(node, answers, scope)`.

- [ ] **Step 1: Write the failing Vitest test**

Create `mobile/src/domain/form-options.test.ts`:
- reference field with model option `{_id:"id-1", name:"نوع برخورد"}` + manual item `{value:"64b...10", label:"نوع  برخورد"}` + another manual `{value:"64b...11", label:"دستی"}` returns 2 items: model first, duplicate manual skipped, `دستی` included;
- `allowedIds: ["id-1"]` filters model options but keeps manual items;
- `optionsFilter` static keeps only listed value from merged list;
- boolean field without options still returns `بله`/`خیر`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/domain/form-options.test.ts` in `mobile`.
Expected: FAIL — module missing.

- [ ] **Step 3: Implement**

- Add `mobile/src/domain/form-options.ts` with `resolveFieldOptionItems` using `mergeReferenceOptions` and `resolveOptions` from `@forms`.
- In `form-node.tsx`, replace the `useOptionItems` body with `useMemo(() => resolveFieldOptionItems(node, answers, options, scope), [node, answers, options, scope])` and remove now-unused imports if any.

- [ ] **Step 4: Run tests/typecheck**

Run in `mobile`: `npx vitest run src/domain/form-options.test.ts` then `npx tsc --noEmit`.
Expected: PASS.

---

### Task 8: Final verification

- [ ] Run shared engine: `deno test -A test/` and `deno check src/index.ts` in `shared/form-engine`.
- [ ] Run backend targeted tests one at a time in `back`:
  `deno test -A test/form-definition-schema-test.ts`
  `deno test -A test/form-definition-test.ts`
  `deno test -A test/manual-reference-answers-test.ts`
  `deno test -A test/report-attribution-test.ts`
  `deno test -A test/incident-report-test.ts`
  `deno test -A test/review-form-answers-test.ts`
- [ ] Run frontend: `npx tsc --noEmit` and `npm run lint` in `front`.
- [ ] Run mobile: `npx vitest run src/domain/form-options.test.ts` and `npx tsc --noEmit` in `mobile`.
- [ ] Review `git diff` for accidental unrelated changes (especially `back/models/` files other than `form_definition.ts` and do not revert pre-existing `AGENTS.md` / Task 1 changes).
