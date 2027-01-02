# Design: page/section condition editing in the form builder

Date: 2027-01-02

## Problem

The backend and shared engine already validate and evaluate `visibleWhen` and
`requiredWhen` on pages and sections, but the form builder UI only lets an
author edit fields/groups. Existing page conditions (for example the `people`
page of «فرم تصادفات») are invisible and uneditable, and reference-field
conditions can only be authored as raw Mongo ids typed by hand.

## Changes

1. **Selectable pages** — clicking a page header/title in `NodeTree` selects the
   page (ring highlight) and opens its settings panel in `FormBuilder`. A page
   selection is distinct from a node selection; the page panel wins when both
   match.
2. **Page settings panel** — new `PageEditor` edits `title`, `description`,
   `icon`, `ui` (`form` / `review`), «شرط نمایش» and «شرط الزام» using the
   existing `RuleEditor`.
3. **Reference-aware rules** — `RuleEditor` loads reference options for
   reference fields referenced by the rule via `getReferenceOptions`, merges
   them with `mergeReferenceOptions` (manual items + allowed ids) and offers
   them in the value picker. List operators (`in`, `nin`, `anyIn`, `everyIn`)
   use a multi-select via `RefSelect`; single operators keep `SelectBox`.
   Boolean fields offer بله/خیر. Persian readback resolves option labels as
   well as field labels.
4. **Page tree readback** — `NodeTree` labels come from `allFieldKeys` (nested
   fields included) and show both visible and required conditions.

No backend or engine changes; out of scope is fixing the stored seed values on
existing forms.
