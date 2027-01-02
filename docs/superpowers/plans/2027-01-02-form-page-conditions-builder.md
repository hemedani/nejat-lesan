# Page & section conditions in the form builder — Implementation Plan

Spec: `docs/superpowers/specs/2027-01-02-form-page-conditions-builder-design.md`

## Task 1: value-label aware Persian readback

Files: `front/src/components/org/forms/rule-editor.ts`

- Extend `describeRule(rule, fieldLabels, valueLabel?)` where
  `valueLabel?: (path: string, value: unknown) => string | undefined` formats
  leaf values; fall back to the raw value. Thread through `and`/`or`/`not`.

## Task 2: reference-aware RuleEditor

Files: `front/src/components/org/forms/RuleEditor.tsx`

- Load `getReferenceOptions` for reference fields referenced by the rule when
  the editor is open; store rows per model in state, dependency on sorted model
  key so typing in a text value does not refetch.
- Build options per field: literal items; reference `mergeReferenceOptions`
  with fetched rows mapped `{_id,name}`; boolean بله/خیر.
- Pass `optionsForPath` to `RuleTreeEditor`.
- Value control: list ops use `RefSelect multiple` when options exist; single
  ops use `SelectBox`; otherwise keep the text input. Switching op normalizes
  scalar/list values.
- Use `valueLabel` in the header readback and «معنی شرط» box.

## Task 3: page settings panel and selection

Files:
- `front/src/components/org/forms/PageEditor.tsx` (new)
- `front/src/components/org/forms/NodeTree.tsx`
- `front/src/components/org/forms/FormBuilder.tsx`

- `PageEditor` edits title, description, icon, `ui`, visibleWhen, requiredWhen
  using `MyInput`, `IconPicker`, `SelectBox`, `RuleEditor`.
- `NodeTree` `PageBlock`: header click selects page, selected ring, labels via
  `allFieldKeys`, show requiredWhen banner too.
- `FormBuilder`: `selectedPage` memo, clear selection when neither node nor page
  exists, render `PageEditor` panel when a page is selected, update hint text.

## Task 4: verification

- `pnpm exec tsc --noEmit` in `front/`.
- `pnpm exec eslint <changed files>` in `front/`.
- If shared engine touched: `deno test shared/form-engine/test/` (not expected).
