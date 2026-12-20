/**
 * Form answer state and persistence.
 *
 * Pure domain logic only: no React, no native modules. That is what makes it
 * unit-testable in the `node` Vitest environment, and it is required by the
 * mobile rule that validation and transitions belong in testable domain logic
 * rather than inside visual components.
 *
 * Draft persistence follows the app's existing shape: the whole answer tree is
 * stored as JSON on the `drafts` row, so an officer's in-progress report
 * survives navigation, backgrounding and device restart. Merges are shallow and
 * never drop unknown keys, so a draft written by a newer app build is not
 * damaged by an older one replaying it.
 */

import {
  applyCascades,
  evalRule,
  isNodeVisible,
  resolveOptions,
  resolveScoped,
  validateForm,
  visiblePages,
  visibleSections,
  walkNodes,
} from '@forms';
import type {
  AnswerTree,
  AnswerValue,
  ContentNode,
  FieldNode,
  FormDefinition,
  Issue,
  RepeatableNode,
  ValidationResult,
} from '@forms';
import { DEFAULT_SCHEMA_VERSION } from '@forms';

// ---------------------------------------------------------------------------
// Definition normalisation
// ---------------------------------------------------------------------------

/**
 * Coerce a stored or cached definition into the shape the engine expects.
 *
 * A definition cached by an older app build may lack `pages` or carry nodes the
 * current engine does not understand. Normalising here means the renderer never
 * has to defend against a malformed cache, and the schema check below is the one
 * place that decides whether a definition is usable at all.
 */
export const normalizeDefinition = (raw: unknown): FormDefinition => {
  const source = (raw ?? {}) as Partial<FormDefinition>;
  const pages = Array.isArray(source.pages) ? source.pages : [];
  return {
    schemaVersion: typeof source.schemaVersion === 'number'
      ? source.schemaVersion
      : DEFAULT_SCHEMA_VERSION,
    name: typeof source.name === 'string' ? source.name : '',
    pages: pages
      .filter((page) => page && typeof page.key === 'string')
      .map((page, index) => ({
        ...page,
        title: page.title ?? `مرحله ${index + 1}`,
        order: typeof page.order === 'number' ? page.order : index + 1,
        sections: Array.isArray(page.sections) ? page.sections : [],
      })),
  };
};

/**
 * Whether this app build can render a definition.
 *
 * A newer `schema_version` means the tree may contain node kinds we have no
 * renderer for. Showing a partly-correct form would let an officer file a report
 * with missing questions, so an unreadable definition falls back to the built-in
 * flows instead — the same treatment the legacy process wizard gave an
 * unrenderable `dto` question.
 */
export const isDefinitionRenderable = (
  definition: FormDefinition,
  supportedSchemaVersion = DEFAULT_SCHEMA_VERSION,
): boolean =>
  Array.isArray(definition.pages) &&
  definition.pages.length > 0 &&
  (definition.schemaVersion ?? DEFAULT_SCHEMA_VERSION) <= supportedSchemaVersion;

// ---------------------------------------------------------------------------
// Answer tree transitions — every one returns a new tree
// ---------------------------------------------------------------------------

type RowRecord = Record<string, AnswerValue>;

const isRow = (value: unknown): value is RowRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Set a top-level answer. */
export const setAnswer = (
  tree: AnswerTree,
  key: string,
  value: AnswerValue | undefined,
): AnswerTree => {
  const next: AnswerTree = { ...tree };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
};

/** Toggle a value inside a multi-select answer. */
export const toggleMultiAnswer = (
  tree: AnswerTree,
  key: string,
  value: string,
): AnswerTree => {
  const current = tree[key];
  const list = Array.isArray(current) ? (current as string[]) : [];
  return setAnswer(
    tree,
    key,
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value],
  );
};

/**
 * Set a field's value and apply the cascades it declares.
 *
 * Clearing matters: switching a plate from `ملی` to `موتورسیکلت` leaves a
 * four-part national plate in a field that now expects two digits. Rather than
 * filing a value that no longer means anything, the definition declares which
 * dependents to drop and the engine does it.
 */
export const setFieldAnswer = (
  definition: FormDefinition,
  tree: AnswerTree,
  key: string,
  value: AnswerValue | undefined,
): AnswerTree => {
  // `key` may be an instance path (`vehicles[0].plateType`). Seeding the value
  // through `setAnswer` would then create a top-level property literally named
  // "vehicles[0].plateType", so the write is delegated to the engine's cascade
  // pass, which places it at the correct address.
  //
  // Clearing has no cascade: there is no new value for dependent rules to see,
  // and the engine already treats an unchanged answer as a no-op.
  if (value === undefined) {
    const addressed = splitInstancePath(key);
    return addressed
      ? setRowAnswer(tree, addressed.repeatable, addressed.index, addressed.field, undefined)
      : setAnswer(tree, key, undefined);
  }
  return applyCascades(definition, tree, key, value);
};

/**
 * Split `vehicles[0].plateType` into its repeatable, row index and leaf key.
 *
 * Returns `undefined` for a plain top-level key, which has no row to address.
 */
const splitInstancePath = (
  key: string,
): { repeatable: string; index: number; field: string } | undefined => {
  const match = /^([^.[\]]+)\[(\d+)]\.(.+)$/.exec(key);
  if (!match) return undefined;
  return { repeatable: match[1], index: Number(match[2]), field: match[3] };
};

/** Append an empty row to a repeatable, respecting `maxItems`. */
export const addRow = (
  definition: FormDefinition,
  tree: AnswerTree,
  key: string,
): AnswerTree => {
  const node = findRepeatable(definition, key);
  const current = Array.isArray(tree[key]) ? (tree[key] as RowRecord[]) : [];
  const max = node?.maxItems;
  if (typeof max === 'number' && current.length >= max) return tree;

  const row: RowRecord = {};
  // Seed defaults so a new row starts from the definition, not blank.
  if (node) {
    walkNodes({ schemaVersion: 1, name: '', pages: [fakePage(node)] }, {}, (child) => {
      if (child.kind === 'field' && child.defaultValue !== undefined) {
        row[child.key] = child.defaultValue;
      }
    });
  }
  return { ...tree, [key]: [...current, row] };
};

/** Remove a row, tolerating an index that no longer exists. */
export const removeRow = (
  tree: AnswerTree,
  key: string,
  index: number,
): AnswerTree => {
  const current = Array.isArray(tree[key]) ? (tree[key] as RowRecord[]) : [];
  if (index < 0 || index >= current.length) return tree;
  return { ...tree, [key]: current.filter((_, position) => position !== index) };
};

/** Set a value inside one row of a repeatable. */
export const setRowAnswer = (
  tree: AnswerTree,
  key: string,
  index: number,
  fieldKey: string,
  value: AnswerValue | undefined,
): AnswerTree => {
  const rows = Array.isArray(tree[key]) ? (tree[key] as RowRecord[]) : [];
  if (index < 0 || index >= rows.length) return tree;
  const row = rows[index] ?? {};
  const nextRows = [...rows];
  // Clearing a field removes its key rather than storing `undefined`: "not
  // answered" and "answered empty" differ to the engine's presence rules.
  if (value === undefined) {
    const { [fieldKey]: _dropped, ...kept } = row;
    void _dropped;
    nextRows[index] = kept;
  } else {
    nextRows[index] = { ...row, [fieldKey]: value };
  }
  return { ...tree, [key]: nextRows };
};

/**
 * Nested repeatable addressing.
 *
 * `path` is the chain of repeatable keys interleaved with the row index chosen at
 * each level, so `['vehicles', 1, 'passengers']` means "the passengers of the
 * second vehicle". Taking the index explicitly matters: an earlier draft
 * addressed the *last* row implicitly, so deleting a passenger from the second
 * vehicle silently edited the first.
 */

type Step = string | number;

const childTree = (row: RowRecord, key: string): AnswerTree =>
  ({ [key]: row[key] } as AnswerTree);

/** Add a row to the repeatable named by the last string step of `path`. */
export const addNestedRow = (
  tree: AnswerTree,
  path: Step[],
  value: RowRecord = {},
): AnswerTree => {
  const [head, ...rest] = path;
  if (typeof head !== 'string') return tree;

  if (rest.length === 0) {
    const rows = Array.isArray(tree[head]) ? (tree[head] as RowRecord[]) : [];
    return { ...tree, [head]: [...rows, value] };
  }

  const index = typeof rest[0] === 'number' ? rest[0] : 0;
  const childKey = rest[1];
  if (typeof childKey !== 'string') return tree;

  const rows = Array.isArray(tree[head]) ? (tree[head] as RowRecord[]) : [];
  if (index < 0 || index >= rows.length) return tree;

  const nextRows = [...rows];
  const row = rows[index] ?? {};
  nextRows[index] = {
    ...row,
    [childKey]: addNestedRow(
      { ...childTree(row, childKey) },
      [childKey, ...rest.slice(2)],
      value,
    )[childKey],
  };
  return { ...tree, [head]: nextRows };
};

/** Remove row `index` from the repeatable named by the last step of `path`. */
export const removeNestedRow = (
  tree: AnswerTree,
  path: Step[],
  index: number,
): AnswerTree => {
  const [head, ...rest] = path;
  if (typeof head !== 'string') return tree;

  if (rest.length === 0) return removeRow(tree, head, index);

  const rowIndex = typeof rest[0] === 'number' ? rest[0] : 0;
  const childKey = rest[1];
  if (typeof childKey !== 'string') return tree;

  const rows = Array.isArray(tree[head]) ? (tree[head] as RowRecord[]) : [];
  if (rowIndex < 0 || rowIndex >= rows.length) return tree;

  const nextRows = [...rows];
  const row = rows[rowIndex] ?? {};
  nextRows[rowIndex] = {
    ...row,
    [childKey]: removeNestedRow(
      { ...childTree(row, childKey) },
      [childKey, ...rest.slice(2)],
      index,
    )[childKey],
  };
  return { ...tree, [head]: nextRows };
};

/** Write a leaf value inside the repeatable named by the last step of `path`. */
export const setNestedRowAnswer = (
  tree: AnswerTree,
  path: Step[],
  index: number,
  fieldKey: string,
  value: AnswerValue | undefined,
): AnswerTree => {
  const [head, ...rest] = path;
  if (typeof head !== 'string') return tree;

  if (rest.length === 0) return setRowAnswer(tree, head, index, fieldKey, value);

  const rowIndex = typeof rest[0] === 'number' ? rest[0] : 0;
  const childKey = rest[1];
  if (typeof childKey !== 'string') return tree;

  const rows = Array.isArray(tree[head]) ? (tree[head] as RowRecord[]) : [];
  if (rowIndex < 0 || rowIndex >= rows.length) return tree;

  const nextRows = [...rows];
  const row = rows[rowIndex] ?? {};
  nextRows[rowIndex] = {
    ...row,
    [childKey]: setNestedRowAnswer(
      { ...childTree(row, childKey) },
      [childKey, ...rest.slice(2)],
      index,
      fieldKey,
      value,
    )[childKey],
  };
  return { ...tree, [head]: nextRows };
};

// ---------------------------------------------------------------------------
// Addressing a field inside a repeatable row
// ---------------------------------------------------------------------------

/**
 * Render a row chain as an instance path.
 *
 * `['vehicles', 0]` → `vehicles[0]`
 * `['vehicles', 0, 'passengers', 1]` → `vehicles[0].passengers[1]`
 *
 * This is the form the engine's cascade pass addresses a row with, which is what
 * lets a row field be written through `setFieldAnswer` — and therefore keeps the
 * definition's `clearOnChange` cascade working *inside* a row, as the QA form's
 * licence-plate reset requires.
 */
export const instancePathOf = (path: readonly Step[]): string => {
  let rendered = '';
  for (const step of path) {
    if (typeof step === 'number') rendered += `[${step}]`;
    else rendered += rendered ? `.${step}` : step;
  }
  return rendered;
};

/**
 * Rows of a repeatable, read from the nearest enclosing row that defines them.
 *
 * A nested repeatable's rows live on their parent row, not at the answer root —
 * `answers.passengers` does not exist when passengers sit inside a vehicle — so
 * this mirrors `readValue`'s innermost-outward search.
 */
export const readRows = (
  answers: AnswerTree,
  scope: readonly AnswerValue[],
  key: string,
): RowRecord[] => {
  for (let index = scope.length - 1; index >= 0; index--) {
    const candidate = scope[index];
    if (isRow(candidate) && Array.isArray(candidate[key])) {
      return candidate[key] as RowRecord[];
    }
  }
  return Array.isArray(answers[key]) ? (answers[key] as RowRecord[]) : [];
};

/**
 * Write one leaf inside a repeatable row, addressed by its row chain.
 *
 * `rowPath` ends in the row's index (`['vehicles', 0]`).
 *
 * Setting delegates to `setFieldAnswer` on the row's instance path, so the
 * field's declared cascade clears run anchored to *this* row. Clearing delegates
 * to `setNestedRowAnswer`, whose leaf `setRowAnswer` deletes the key outright —
 * the engine distinguishes "not answered" from "answered empty", and the cascade
 * pass has no delete at a nested path.
 */
export const setRowFieldAnswer = (
  definition: FormDefinition,
  tree: AnswerTree,
  rowPath: readonly Step[],
  fieldKey: string,
  value: AnswerValue | undefined,
): AnswerTree => {
  const rowIndex = rowPath[rowPath.length - 1];
  if (typeof rowIndex !== 'number') return tree;
  const repeatablePath = rowPath.slice(0, -1);
  if (value === undefined) {
    return setNestedRowAnswer(tree, repeatablePath, rowIndex, fieldKey, undefined);
  }
  return setFieldAnswer(
    definition,
    tree,
    `${instancePathOf(rowPath)}.${fieldKey}`,
    value,
  );
};

// ---------------------------------------------------------------------------
// Confirmation, one-time auto-added rows, and review summaries
// ---------------------------------------------------------------------------

const readScopedValue = (
  answers: AnswerTree,
  scope: readonly AnswerValue[],
  key: string,
): AnswerValue | undefined => {
  for (let index = scope.length - 1; index >= 0; index--) {
    const row = scope[index];
    if (isRow(row) && row[key] !== undefined) return row[key];
  }
  return answers[key];
};

const sameAnswer = (
  left: AnswerValue | undefined,
  right: AnswerValue | undefined,
): boolean => {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length &&
      left.every((item, index) => sameAnswer(item, right[index]));
  }
  if (isRow(left) && isRow(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    return leftKeys.length === rightKeys.length &&
      leftKeys.every((key) =>
        Object.prototype.hasOwnProperty.call(right, key) &&
        sameAnswer(left[key], right[key])
      );
  }
  return false;
};

/** Does this value carry any answer a destructive change would lose? */
const hasMeaningfulData = (value: AnswerValue | undefined): boolean => {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.some((item) => hasMeaningfulData(item));
  if (isRow(value)) return Object.values(value).some((item) => hasMeaningfulData(item));
  return true;
};

/**
 * Should changing `node` to `next` ask the officer before clearing dependents?
 *
 * The conditional clear rules have to be evaluated against the tree *after* the
 * candidate value is applied — otherwise a rule like "clear people when the new
 * collision is not pedestrian" would read the old collision and answer no.
 */
export const shouldConfirmChange = (
  node: FieldNode,
  answers: AnswerTree,
  scope: readonly AnswerValue[],
  next: AnswerValue | undefined,
): boolean => {
  if (!node.confirmOnChange) return false;

  const current = readScopedValue(answers, scope, node.key);
  if (sameAnswer(current, next)) return false;

  const preview =
    scope.length === 0
      ? {
        answers: (() => {
          const copy: AnswerTree = { ...answers };
          if (next === undefined) delete copy[node.key];
          else copy[node.key] = next;
          return copy;
        })(),
        scope: [] as AnswerValue[],
      }
      : {
        answers,
        scope: (() => {
          const nextScope = [...scope];
          const lastIndex = nextScope.length - 1;
          const last = nextScope[lastIndex];
          if (isRow(last)) {
            const nextRow: RowRecord = { ...last };
            if (next === undefined) delete nextRow[node.key];
            else nextRow[node.key] = next;
            nextScope[lastIndex] = nextRow;
          }
          return nextScope;
        })(),
      };

  const targets: string[] = [];
  for (const path of node.clearOnChange ?? []) {
    if (typeof path === 'string' && path.length > 0) targets.push(path);
  }
  for (const conditional of node.clearOnChangeWhen ?? []) {
    if (!conditional || !Array.isArray(conditional.paths)) continue;
    if (!evalRule(conditional.when, preview.answers, preview.scope)) continue;
    for (const path of conditional.paths) {
      if (typeof path === 'string' && path.length > 0) targets.push(path);
    }
  }
  if (targets.length === 0) return false;

  return targets.some((target) =>
    resolveScoped(answers, target, [...scope]).some((value) => hasMeaningfulData(value))
  );
};

/**
 * Add the first row for visible top-level repeatables marked `autoAddFirst`.
 *
 * The seeded key is recorded so a deleted first row is not recreated on the
 * next visit or restart. Calls with nothing left to seed return the same tree
 * and marker array, keeping React state and draft persistence no-ops cheap.
 */
export const seedAutoAddedRows = (
  definition: FormDefinition,
  answers: AnswerTree,
  seededKeys: string[],
  visibleKeys: ReadonlySet<string>,
): { answers: AnswerTree; seededKeys: string[] } => {
  const seeded = new Set(seededKeys);
  let nextAnswers: AnswerTree | null = null;
  let nextKeys: string[] | null = null;

  for (const page of definition.pages ?? []) {
    for (const section of page.sections ?? []) {
      for (const node of section.nodes ?? []) {
        if (node.kind !== 'repeatable' || !node.autoAddFirst) continue;
        if (seeded.has(node.key) || !visibleKeys.has(node.key)) continue;

        const current = (nextAnswers ?? answers)[node.key];
        const rows = Array.isArray(current) ? (current as AnswerValue[]) : [];
        if (rows.length > 0) continue;
        if (typeof node.maxItems === 'number' && node.maxItems <= 0) continue;

        if (!nextAnswers) nextAnswers = { ...answers };
        if (!nextKeys) nextKeys = [...seededKeys];
        nextAnswers[node.key] = [...rows, {}];
        nextKeys.push(node.key);
        seeded.add(node.key);
      }
    }
  }

  return nextAnswers && nextKeys
    ? { answers: nextAnswers, seededKeys: nextKeys }
    : { answers, seededKeys };
};

export type ReviewSummaryRow = {
  nodeKey: string;
  label: string;
  value: string;
};

export type ReviewSummarySection = {
  key: string;
  title: string;
  rows: ReviewSummaryRow[];
};

export type ReviewSummaryEntry = {
  pageKey: string;
  sections: ReviewSummarySection[];
};

const formatAnswer = (
  node: FieldNode,
  value: AnswerValue | undefined,
  answers: AnswerTree,
  scope: readonly AnswerValue[],
): string => {
  if (value === undefined || value === null) return '';

  const options = resolveOptions(node, answers, [...scope]);
  const labelOf = (item: AnswerValue): string => {
    if (item === undefined || item === null) return '';
    if (typeof item === 'string') {
      return options.find((option) => option.value === item)?.label ?? item;
    }
    if (typeof item === 'number') {
      const raw = String(item);
      return options.find((option) => option.value === raw)?.label ?? raw;
    }
    if (typeof item === 'boolean') {
      return options.find((option) => option.value === String(item))?.label ??
        (item ? 'بله' : 'خیر');
    }
    if (Array.isArray(item)) {
      return item.map(labelOf).filter((part) => part.trim() !== '').join('، ');
    }
    if (isRow(item)) {
      if (typeof item.latitude === 'number' && typeof item.longitude === 'number') {
        return `${item.latitude}, ${item.longitude}`;
      }
      return JSON.stringify(item);
    }
    return String(item);
  };

  return labelOf(value);
};

const joinLabels = (prefix: string | undefined, label: string): string =>
  prefix ? `${prefix} — ${label}` : label;

const collectSummaryRows = (
  nodes: readonly ContentNode[],
  answers: AnswerTree,
  scope: readonly AnswerValue[],
  rows: ReviewSummaryRow[],
  labelPrefix?: string,
): void => {
  for (const node of nodes) {
    if (!isNodeVisible(node, answers, [...scope])) continue;

    if (node.kind === 'field') {
      rows.push({
        nodeKey: node.key,
        label: joinLabels(labelPrefix, node.label),
        value: formatAnswer(node, readScopedValue(answers, scope, node.key), answers, scope),
      });
      continue;
    }

    if (node.kind === 'group') {
      const groupPrefix = node.label
        ? joinLabels(labelPrefix, node.label)
        : labelPrefix;
      collectSummaryRows(node.children, answers, scope, rows, groupPrefix);
      continue;
    }

    const repeatableRows = readRows(answers, scope, node.key);
    rows.push({
      nodeKey: node.key,
      label: joinLabels(labelPrefix, node.label),
      value: `${repeatableRows.length} مورد`,
    });

    const itemName = node.itemLabel ?? node.label;
    for (let index = 0; index < repeatableRows.length; index++) {
      const row = repeatableRows[index];
      const rowScope = [...scope, row as AnswerValue];
      const rowPrefix = joinLabels(labelPrefix, `${itemName} ${index + 1}`);
      collectSummaryRows(node.children, answers, rowScope, rows, rowPrefix);
    }
  }
};

/**
 * Build the read-only summaries shown on a review page.
 *
 * Only visible pages/sections/nodes contribute, options are rendered with their
 * Persian labels (raw unknown values survive as text), and repeatable counts
 * plus every visible row field are included. The review page itself is omitted
 * because its fields are rendered directly below the summaries.
 */
export const buildReviewSummaries = (
  definition: FormDefinition,
  answers: AnswerTree,
): ReviewSummaryEntry[] => {
  const summaries: ReviewSummaryEntry[] = [];
  for (const page of visiblePages(definition, answers)) {
    if (page.ui === 'review') continue;
    const sections: ReviewSummarySection[] = [];
    for (const section of visibleSections(page, answers)) {
      const rows: ReviewSummaryRow[] = [];
      collectSummaryRows(section.nodes ?? [], answers, [], rows);
      sections.push({ key: section.key, title: section.title, rows });
    }
    summaries.push({ pageKey: page.key, sections });
  }
  return summaries;
};

// ---------------------------------------------------------------------------
// Visibility and validation
// ---------------------------------------------------------------------------

/** Pages currently reachable, honouring `visibleWhen`. */
export const reachablePages = (
  definition: FormDefinition,
  tree: AnswerTree,
) => visiblePages(definition, tree);

/**
 * Issues for one page only, so a stepper can show a per-step badge without
 * validating the whole form.
 */
export const validatePage = (
  definition: FormDefinition,
  tree: AnswerTree,
  pageKey: string,
): ValidationResult => {
  const full = validateForm(definition, tree);
  const page = definition.pages.find((candidate) => candidate.key === pageKey);
  const keys = new Set<string>();
  for (const section of page?.sections ?? []) {
    for (const node of section.nodes ?? []) collectKeys(node, keys);
  }
  const inPage = (issue: Issue) => keys.has(issue.nodeKey);

  return {
    errors: full.errors.filter(inPage),
    warnings: full.warnings.filter(inPage),
    blockedPages: full.blockedPages.filter((key) => key === pageKey),
  };
};

/**
 * Whether the officer may leave the current page.
 *
 * Only blocking errors on this page matter: a missing question two steps ahead is
 * not this step's problem, and blocking here would trap the officer in a page
 * they have already filled correctly.
 */
export const canLeavePage = (
  definition: FormDefinition,
  tree: AnswerTree,
  pageKey: string,
): boolean => validatePage(definition, tree, pageKey).errors.length === 0;

/** Full-form validation, for the final submit check. */
export const validateAll = (
  definition: FormDefinition,
  tree: AnswerTree,
): ValidationResult => validateForm(definition, tree);

/** Issues keyed by node, so a field can show its own error inline. */
export const issuesByNode = (
  result: ValidationResult,
): { errors: Map<string, Issue[]>; warnings: Map<string, Issue[]> } => {
  const errors = new Map<string, Issue[]>();
  const warnings = new Map<string, Issue[]>();
  for (const issue of result.errors) {
    errors.set(issue.nodeKey, [...(errors.get(issue.nodeKey) ?? []), issue]);
  }
  for (const issue of result.warnings) {
    warnings.set(issue.nodeKey, [...(warnings.get(issue.nodeKey) ?? []), issue]);
  }
  return { errors, warnings };
};

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

/**
 * Merge answers onto a saved draft without discarding unknown keys.
 *
 * The mobile rule is explicit that fields a build does not render must not be
 * silently dropped, so this is a shallow merge in both directions: the new
 * answers win for keys they mention, and everything else from the stored draft
 * survives.
 */
export const mergeAnswers = (
  stored: Record<string, unknown> | undefined,
  incoming: AnswerTree,
): AnswerTree => {
  const base: AnswerTree = { ...((stored ?? {}) as AnswerTree) };
  for (const [key, value] of Object.entries(incoming)) {
    if (value === undefined) continue;
    base[key] = value;
  }
  return base;
};

/** A point captured outside the form, e.g. on the map screen. */
export type CapturedLocation = { latitude: number; longitude: number };

/**
 * Project answers the app captured *before* the form was opened into the tree.
 *
 * A `location` field is a capture marker, not an input: the officer sets the
 * point on the map screen and it lands on the draft, so the field itself never
 * writes an answer. Without this projection the form cannot see the location at
 * all — and because the QA definition marks that field `must()`, the first page
 * is unsatisfiable and the officer can never reach step two.
 *
 * The map screen is the single source of truth for a `location` field, so the
 * captured point is written unconditionally: re-running this after the officer
 * moves the point updates the answer, and an answer left over in a saved draft
 * cannot shadow the real coordinate column.
 *
 * Matching is by field **type**, not by key, so a definition may name the field
 * whatever it likes. Only top-level fields are seeded: one captured point cannot
 * address a `location` field inside a repeatable's rows, and guessing which row
 * it meant would be wrong.
 */
export const seedCapturedAnswers = (
  definition: FormDefinition,
  answers: AnswerTree,
  captured: { location?: CapturedLocation | null },
): AnswerTree => {
  const point = captured.location;
  if (!point) return answers;

  let seeded: AnswerTree | null = null;
  walkNodes(definition, answers, (node, meta) => {
    if (node.kind !== 'field') return;
    // Repeatable rows are skipped deliberately — see the note above.
    if (meta.depth !== 0 || meta.scope.length > 0) return;
    const field = node as FieldNode;
    if (field.type !== 'location') return;

    seeded = {
      ...(seeded ?? answers),
      [field.key]: { latitude: point.latitude, longitude: point.longitude },
    };
  });

  return seeded ?? answers;
};

/** Serialize answers for the `drafts.payload_json` column. */
export const serializeAnswers = (tree: AnswerTree): string =>
  JSON.stringify(tree ?? {});

/** Parse stored answers, tolerating corrupt or absent JSON. */
export const parseAnswers = (raw: string | undefined): AnswerTree => {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as AnswerTree)
      : {};
  } catch {
    // A corrupt draft must not block incident creation; the officer starts fresh
    // rather than losing the whole screen.
    return {};
  }
};

// ---------------------------------------------------------------------------
// Introspection helpers
// ---------------------------------------------------------------------------

const collectKeys = (node: ContentNode, into: Set<string>): void => {
  into.add(node.key);
  if (node.kind !== 'field') {
    for (const child of node.children) collectKeys(child, into);
  }
};

const findRepeatable = (
  definition: FormDefinition,
  key: string,
): RepeatableNode | undefined => {
  let found: RepeatableNode | undefined;
  for (const page of definition.pages) {
    for (const section of page.sections) {
      const visit = (nodes: ContentNode[]) => {
        for (const node of nodes) {
          if (node.key === key && node.kind === 'repeatable') found = node;
          if (node.kind !== 'field') visit(node.children);
        }
      };
      visit(section.nodes);
    }
  }
  return found;
};

/** Wrap a single container so `walkNodes` can read its children. */
const fakePage = (node: ContentNode) => ({
  key: 'wrapper',
  title: '',
  order: 1,
  sections: [{ key: 'wrapperSection', title: '', order: 1, nodes: [node] }],
});

/** Is a container's child visible given the answers, scoped to one row? */
export const childIsVisible = (
  definition: FormDefinition,
  node: ContentNode,
  tree: AnswerTree,
  scope: AnswerValue[] = [],
): boolean => isNodeVisible(node, tree, scope);