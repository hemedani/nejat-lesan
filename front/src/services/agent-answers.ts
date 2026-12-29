import {
  equipmentComponentById,
  isEmptyAnswer,
  isNodeVisible,
  mergeReferenceOptions,
} from "@forms";
import type {
  AnswerTree,
  AnswerValue,
  ContentNode,
  FieldNode,
  FormDefinition,
  OptionItem,
  PageNode,
} from "@forms";
import type { AttachmentDto, DynamicAnswerRow } from "@/types/report-detail";
import { resolveFileAnswer } from "@/services/answer-files";
import {
  labelForQuestion,
  labelForStep,
  optionLabelFor,
} from "@/services/process-labels";
import { formatJalaliDateTime } from "@/utils/formatters";
import { tehranWallClockToInstant } from "@/utils/tehran-time";
import { formatJalaliInput } from "@/utils/review-queue";

/**
 * Everything the officer entered, shaped for the at-a-glance overview panel.
 *
 * Two sources feed one model:
 *
 * - a form-filed report (`form_answers` + its form definition), walked
 *   recursively so repeatables become nested cards («وسیله نقلیه ۱» → «راننده ۱»)
 *   instead of flat `vehicles[0].driver[0].driver_gender` rows;
 * - a legacy report (`dynamic_answers`), grouped by step and resolved against
 *   the built-in patrol form, which is the only source of labels it has.
 *
 * The builder only emits values the officer actually supplied — empty leaves are
 * skipped — so the panel reads as a record of what happened rather than a form
 * full of blanks. It never mutates the report; the editable tabs above remain
 * the single write path.
 */

export type EntryTone = "danger" | "warn" | "success" | "info";

export type ReferenceOptionMap = Record<
  string,
  Array<{ _id: string; name: string }>
>;

export type OverviewField = {
  kind: "field";
  key: string;
  label: string;
  text: string;
  /** Enclosing repeatable's name and row, for legacy dynamic answers. */
  group?: string;
  files?: AttachmentDto[];
  tone?: EntryTone;
  multiline?: boolean;
  ltr?: boolean;
  /** Lower-cased haystack used by the panel's search box. */
  searchText: string;
};

export type OverviewGroup = {
  kind: "group";
  key: string;
  label?: string;
  entries: OverviewEntry[];
};

export type OverviewRow = {
  key: string;
  title: string;
  entries: OverviewEntry[];
};

export type OverviewRepeatable = {
  kind: "repeatable";
  key: string;
  label: string;
  rows: OverviewRow[];
};

export type OverviewEntry = OverviewField | OverviewGroup | OverviewRepeatable;

export type OverviewSection = {
  key: string;
  title: string;
  entries: OverviewEntry[];
};

export type OverviewStat = { label: string; count: number };

export type OverviewModel = {
  sections: OverviewSection[];
  fieldCount: number;
  stats: OverviewStat[];
  fileCount: number;
  severity?: { label: string; tone?: EntryTone };
  /** False when the report has no recorded answers at all. */
  hasContent: boolean;
  /** True when answers exist but the form definition could not be resolved. */
  definitionMissing?: boolean;
};

export type BuildOverviewOptions = {
  files: Map<string, AttachmentDto>;
  referenceOptions?: ReferenceOptionMap;
};

type BuildContext = {
  files: Map<string, AttachmentDto>;
  referenceOptions?: ReferenceOptionMap;
  statCounts: Map<string, number>;
  statOrder: string[];
  fileIds: Set<string>;
  fieldCount: number;
  severity?: { label: string; tone?: EntryTone };
};

const createContext = (options: BuildOverviewOptions): BuildContext => ({
  files: options.files,
  referenceOptions: options.referenceOptions,
  statCounts: new Map(),
  statOrder: [],
  fileIds: new Set(),
  fieldCount: 0,
});

/** Reserve a stat slot in traversal order, so parents precede their children. */
const reserveStat = (ctx: BuildContext, label: string): void => {
  if (ctx.statCounts.has(label)) return;
  ctx.statOrder.push(label);
  ctx.statCounts.set(label, 0);
};

const bumpStat = (ctx: BuildContext, label: string, count: number): void => {
  if (count <= 0) return;
  reserveStat(ctx, label);
  ctx.statCounts.set(label, (ctx.statCounts.get(label) ?? 0) + count);
};

const finalize = (
  ctx: BuildContext,
  sections: OverviewSection[],
): OverviewModel => ({
  sections,
  fieldCount: ctx.fieldCount,
  stats: ctx.statOrder
    .map((label) => ({ label, count: ctx.statCounts.get(label) ?? 0 }))
    .filter((stat) => stat.count > 0),
  fileCount: ctx.fileIds.size,
  severity: ctx.severity,
  hasContent: ctx.fieldCount > 0,
});

/** Sort by `order`, preserving declaration order for equal orders. */
const ordered = <T extends { order?: number }>(list: T[]): T[] =>
  list
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) => (a.item.order ?? 0) - (b.item.order ?? 0) || a.index - b.index,
    )
    .map(({ item }) => item);

const isRecord = (value: unknown): value is Record<string, AnswerValue> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const faDigits = (input: string): string =>
  input.replace(/[0-9]/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)] ?? digit);

const rawText = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return formatNumber(value);
  if (typeof value === "boolean") return value ? "بله" : "خیر";
  if (Array.isArray(value)) {
    return value
      .map((item) => rawText(item))
      .filter(Boolean)
      .join("، ");
  }
  if (isRecord(value)) return formatObject(value);
  return String(value);
};

const formatNumber = (value: number): string =>
  Number.isFinite(value)
    ? value.toLocaleString("fa-IR", { maximumFractionDigits: 5 })
    : String(value);

const formatObject = (value: Record<string, AnswerValue>): string => {
  const parts = Object.values(value)
    .map((item) =>
      typeof item === "string" || typeof item === "number"
        ? String(item).trim()
        : "",
    )
    .filter(Boolean);
  return parts.length ? parts.join(" ") : JSON.stringify(value);
};

const formatPlate = (value: AnswerValue): string => {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value
      .map((part) => String(part ?? "").trim())
      .filter(Boolean)
      .join(" ");
  }
  if (isRecord(value)) return formatObject(value);
  return rawText(value);
};

const formatLocation = (value: AnswerValue): string | null => {
  if (!isRecord(value)) return null;
  let lat = value.latitude ?? value.lat;
  let lng = value.longitude ?? value.lng;
  if (
    (typeof lat !== "number" || typeof lng !== "number") &&
    value.type === "Point" &&
    Array.isArray(value.coordinates)
  ) {
    lng = value.coordinates[0];
    lat = value.coordinates[1];
  }
  if (
    typeof lat !== "number" ||
    typeof lng !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return null;
  }
  return `${lat.toLocaleString("fa-IR", { maximumFractionDigits: 5 })}، ${
    lng.toLocaleString("fa-IR", { maximumFractionDigits: 5 })
  }`;
};

/** A `date` field: `YYYY-MM-DD` (or an ISO instant's date part) → Jalali date. */
const formatDateValue = (value: AnswerValue): string => {
  if (typeof value !== "string") return rawText(value);
  const trimmed = value.trim();
  const civil = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed);
  if (civil) {
    try {
      return faDigits(
        formatJalaliInput({
          year: Number(civil[1]),
          month: Number(civil[2]),
          day: Number(civil[3]),
        }),
      );
    } catch {
      return faDigits(trimmed);
    }
  }
  if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(trimmed)) return faDigits(trimmed);
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime())
    ? faDigits(trimmed)
    : formatJalaliDateTime(date);
};

/** A `datetime` field: absolute instants in Tehran; naive wall time as Tehran. */
const formatDateTimeValue = (value: AnswerValue): string => {
  if (typeof value !== "string") return rawText(value);
  const trimmed = value.trim();
  if (!trimmed) return "";
  const naive = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    trimmed,
  );
  const date = naive
    ? tehranWallClockToInstant({
        year: Number(naive[1]),
        month: Number(naive[2]),
        day: Number(naive[3]),
        hour: Number(naive[4]),
        minute: Number(naive[5]),
        second: naive[6] ? Number(naive[6]) : 0,
      })
    : new Date(trimmed);
  return Number.isNaN(date.getTime())
    ? trimmed
    : formatJalaliDateTime(date) || trimmed;
};


/** Colour a severity label even when the form definition left it untinted. */
const severityTone = (label: string): EntryTone | undefined => {
  if (label.includes("فوتی") || label.includes("فوت")) return "danger";
  if (label.includes("جرح") || label.includes("مصدوم")) return "warn";
  if (label.includes("خسار")) return "info";
  return undefined;
};

const mapOptionTone = (tone?: string): EntryTone | undefined => {
  if (tone === "danger") return "danger";
  if (tone === "warn") return "warn";
  return undefined;
};

const worseTone = (
  current: EntryTone | undefined,
  next: EntryTone | undefined,
): EntryTone | undefined => {
  const rank: Record<EntryTone, number> = {
    info: 0,
    success: 0,
    warn: 1,
    danger: 2,
  };
  if (!current) return next;
  if (!next) return current;
  return rank[next] > rank[current] ? next : current;
};

const formatWithOptions = (
  value: AnswerValue,
  items: OptionItem[],
  questionKey: string,
): { text: string; tone?: EntryTone } => {
  const byValue = new Map(items.map((item) => [item.value, item]));
  let tone: EntryTone | undefined;

  const labelFor = (raw: string): string => {
    const item = byValue.get(raw);
    if (item) {
      tone = worseTone(tone, mapOptionTone(item.tone));
      return item.label;
    }
    const resolved = optionLabelFor(questionKey, raw);
    if (resolved) return resolved;
    const component = equipmentComponentById(raw);
    if (component && !component.component.requires_custom_label) {
      return component.component.label;
    }
    return raw;
  };

  const values = Array.isArray(value) ? value : [value];
  const labels = values
    .map((item) => {
      if (item === null || item === undefined) return "";
      if (typeof item === "object") return rawText(item);
      return labelFor(String(item));
    })
    .filter((text) => text.length > 0);

  return { text: labels.join("، "), tone };
};

const formatScalarList = (
  value: AnswerValue,
  mapValue: (raw: string) => string,
): string => {
  const values = Array.isArray(value) ? value : [value];
  return values
    .map((item) => {
      if (item === null || item === undefined) return "";
      if (typeof item === "object") return rawText(item);
      return mapValue(String(item));
    })
    .filter((text) => text.length > 0)
    .join("، ");
};

type FieldDisplay = {
  text: string;
  files?: AttachmentDto[];
  tone?: EntryTone;
  multiline?: boolean;
  ltr?: boolean;
};

const displayFieldValue = (
  field: FieldNode,
  value: AnswerValue,
  ctx: BuildContext,
): FieldDisplay => {
  if (field.type === "file") {
    const resolved = resolveFileAnswer(value, ctx.files);
    if (resolved) {
      return {
        text:
          resolved
            .map((file) => file.name)
            .filter(Boolean)
            .join("، ") || `${faDigits(String(resolved.length))} فایل`,
        files: resolved,
      };
    }
    return { text: rawText(value), ltr: true };
  }

  if (field.type === "location") {
    const text = formatLocation(value);
    return text ? { text, ltr: true } : { text: rawText(value) };
  }

  if (field.type === "date") return { text: formatDateValue(value) };
  if (field.type === "datetime") return { text: formatDateTimeValue(value) };
  if (field.type === "time") {
    return {
      text: typeof value === "string" ? faDigits(value) : rawText(value),
      ltr: true,
    };
  }
  if (field.type === "boolean") {
    const truthy =
      value === true ||
      value === "true" ||
      value === "بله" ||
      value === "yes" ||
      value === "1";
    return { text: truthy ? "بله" : "خیر" };
  }

  if (field.options?.kind === "literal") {
    return formatWithOptions(value, field.options.items ?? [], field.key);
  }

  if (field.options?.kind === "reference") {
    const list = ctx.referenceOptions?.[field.options.model] ?? [];
    const mappedModelItems = list.map((option) => ({
      value: option._id,
      label: option.name,
    }));
    const items = mergeReferenceOptions(field.options, mappedModelItems);
    const lookup = new Map(items.map((item) => [item.value, item.label]));
    return {
      text: formatScalarList(value, (raw) => lookup.get(raw) ?? raw),
    };
  }

  if (field.options?.kind === "catalog_components") {
    return {
      text: formatScalarList(value, (raw) => {
        const component = equipmentComponentById(raw);
        return component && !component.component.requires_custom_label
          ? component.component.label
          : raw;
      }),
    };
  }

  if (field.type === "number") {
    const numeric =
      typeof value === "number" ? value : Number(String(value).trim());
    return Number.isFinite(numeric)
      ? { text: formatNumber(numeric), ltr: true }
      : { text: rawText(value), ltr: true };
  }

  if (field.type === "plate") return { text: formatPlate(value), ltr: true };

  if (field.type === "textarea") return { text: rawText(value), multiline: true };

  if (Array.isArray(value)) return { text: formatScalarList(value, (raw) => raw) };
  if (isRecord(value)) return { text: formatObject(value) };
  return { text: rawText(value) };
};

const buildFieldEntry = (
  field: FieldNode,
  value: AnswerValue,
  ctx: BuildContext,
): OverviewField | undefined => {
  const display = displayFieldValue(field, value, ctx);
  if (!display.text && !display.files?.length) return undefined;

  for (const file of display.files ?? []) {
    if (file._id) ctx.fileIds.add(file._id);
  }

  const label = field.label || field.key;
  const names = (display.files ?? [])
    .map((file) => file.name ?? "")
    .filter(Boolean)
    .join(" ");

  return {
    kind: "field",
    key: field.key,
    label,
    text: display.text || "—",
    files: display.files,
    tone: display.tone,
    multiline: display.multiline || (display.text.length > 90 && !display.files),
    ltr: display.ltr,
    searchText: `${label} ${display.text} ${names}`.toLowerCase(),
  };
};

const buildNodes = (
  nodes: ContentNode[],
  answers: AnswerTree,
  container: Record<string, AnswerValue>,
  scope: AnswerValue[],
  ctx: BuildContext,
): OverviewEntry[] => {
  const entries: OverviewEntry[] = [];

  for (const node of ordered(nodes)) {
    if (!isNodeVisible(node, answers, scope)) continue;

    if (node.kind === "field") {
      const value = container[node.key];
      if (value === undefined || isEmptyAnswer(value)) continue;
      const entry = buildFieldEntry(node, value, ctx);
      if (!entry) continue;
      entries.push(entry);
      ctx.fieldCount += 1;
      if (
        !ctx.severity &&
        (node.key === "severity" || (node.label ?? "").includes("شدت"))
      ) {
        ctx.severity = {
          label: entry.text,
          tone: entry.tone ?? severityTone(entry.text),
        };
      }
      continue;
    }

    if (node.kind === "group") {
      const children = buildNodes(
        node.children ?? [],
        answers,
        container,
        scope,
        ctx,
      );
      if (children.length > 0) {
        entries.push({
          kind: "group",
          key: node.key,
          label: node.label,
          entries: children,
        });
      }
      continue;
    }

    const rawRows = Array.isArray(container[node.key])
      ? (container[node.key] as AnswerValue[])
      : [];
    const rows: OverviewRow[] = [];
    const statLabel = node.itemLabel || node.label || node.key;
    if (rawRows.length > 0) reserveStat(ctx, statLabel);
    rawRows.forEach((row, index) => {
      if (!isRecord(row)) return;
      const rowEntries = buildNodes(
        node.children ?? [],
        answers,
        row,
        [...scope, row],
        ctx,
      );
      if (rowEntries.length === 0) return;
      const base = node.itemLabel || node.label || node.key;
      rows.push({
        key: `${node.key}-${index}`,
        title: `${base} ${faDigits(String(index + 1))}`,
        entries: rowEntries,
      });
    });

    if (rows.length > 0) {
      entries.push({
        kind: "repeatable",
        key: node.key,
        label: node.label || node.key,
        rows,
      });
      bumpStat(ctx, statLabel, rows.length);
    }
  }

  return entries;
};

/** Build the overview model from a form-filed report. */
export function buildFormOverview(
  definition: FormDefinition,
  answers: AnswerTree,
  options: BuildOverviewOptions,
): OverviewModel {
  const ctx = createContext(options);
  const sections: OverviewSection[] = [];

  for (const page of ordered(definition.pages ?? []) as PageNode[]) {
    if (!isNodeVisible(page, answers)) continue;
    const entries: OverviewEntry[] = [];
    for (const section of ordered(page.sections ?? [])) {
      if (!isNodeVisible(section, answers)) continue;
      entries.push(
        ...buildNodes(section.nodes ?? [], answers, answers, [], ctx),
      );
    }
    if (entries.length > 0) {
      sections.push({
        key: page.key,
        title: page.title || page.key,
        entries,
      });
    }
  }

  return finalize(ctx, sections);
}

/**
 * Build the overview model from legacy `dynamic_answers`.
 *
 * Rows keep the order the officer answered them and are grouped under their
 * step; the built-in patrol form supplies the labels, exactly as the old answer
 * list did, so a key the built-in form does not know is shown raw rather than
 * hidden.
 */
export function buildDynamicOverview(
  answers: DynamicAnswerRow[],
  files: Map<string, AttachmentDto>,
): OverviewModel {
  const ctx = createContext({ files });
  const groups = new Map<string, OverviewSection>();

  for (const answer of answers) {
    const stepKey = answer.step_key ?? "";
    const resolved = labelForQuestion(answer.question_key);
    const fileList = resolveFileAnswer(answer.answer_ids ?? answer.answer_id, files);
    const text = dynamicAnswerText(answer, fileList);
    if (!text && !fileList?.length) continue;

    const section = groups.get(stepKey) ?? {
      key: stepKey || "other",
      title: labelForStep(stepKey) ?? stepKey ?? "سایر",
      entries: [],
    };

    for (const file of fileList ?? []) {
      if (file._id) ctx.fileIds.add(file._id);
    }

    const label = resolved?.label ?? answer.question_key;
    const group =
      resolved?.group && resolved.row !== undefined
        ? `${resolved.group} ${faDigits(String((resolved.row ?? 0) + 1))}`
        : resolved?.group;
    const names = (fileList ?? [])
      .map((file) => file.name ?? "")
      .filter(Boolean)
      .join(" ");

    section.entries.push({
      kind: "field",
      key: answer.question_key,
      label,
      group,
      text: text || "—",
      files: fileList,
      multiline: !fileList && text.length > 90,
      ltr: !resolved && !fileList,
      searchText: `${label} ${group ?? ""} ${text} ${names}`.toLowerCase(),
    });
    ctx.fieldCount += 1;
    groups.set(stepKey, section);
  }

  const sections = [...groups.values()].filter(
    (section) => section.entries.length > 0,
  );
  return finalize(ctx, sections);
}

function dynamicAnswerText(
  answer: DynamicAnswerRow,
  files?: AttachmentDto[],
): string {
  if (files?.length) {
    return (
      files
        .map((file) => file.name)
        .filter(Boolean)
        .join("، ") || `${faDigits(String(files.length))} فایل`
    );
  }
  if (answer.answer_names?.length) return answer.answer_names.join("، ");
  if (answer.answer_name) return answer.answer_name;
  if (answer.value) {
    return optionLabelFor(answer.question_key, answer.value) ?? answer.value;
  }
  if (answer.answer_ids?.length) return answer.answer_ids.join("، ");
  if (answer.answer_id) return answer.answer_id;
  return "";
}

/**
 * No usable definition — list the answer tree's leaves with their raw paths.
 * Honest rather than hidden: a visible key can be reported, an invented label
 * cannot.
 */
export function buildRawOverview(
  answers: AnswerTree,
  files: Map<string, AttachmentDto>,
): OverviewModel {
  const ctx = createContext({ files });
  const entries: OverviewEntry[] = [];

  const walk = (tree: AnswerTree, prefix: string): void => {
    for (const [key, value] of Object.entries(tree)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (Array.isArray(value)) {
        value.forEach((item, index) => {
          const rowPath = `${path}[${index}]`;
          if (isRecord(item)) {
            walk(item, rowPath);
          } else if (item !== null && item !== undefined) {
            pushLeaf(rowPath, key, item);
          }
        });
        continue;
      }
      if (isRecord(value)) {
        walk(value, path);
        continue;
      }
      if (value === null || value === undefined) continue;
      pushLeaf(path, key, value);
    }
  };

  const pushLeaf = (path: string, label: string, value: AnswerValue): void => {
    if (isEmptyAnswer(value)) return;
    const fileList = resolveFileAnswer(value, files);
    for (const file of fileList ?? []) {
      if (file._id) ctx.fileIds.add(file._id);
    }
    const text = fileList?.length
      ? fileList
          .map((file) => file.name)
          .filter(Boolean)
          .join("، ") || `${faDigits(String(fileList.length))} فایل`
      : rawText(value);
    entries.push({
      kind: "field",
      key: path,
      label: path,
      text: text || "—",
      files: fileList,
      ltr: true,
      searchText: `${label} ${path} ${text}`.toLowerCase(),
    });
    ctx.fieldCount += 1;
  };

  walk(answers, "");

  const sections =
    entries.length > 0
      ? [{ key: "raw", title: "پاسخ‌های ثبت‌شده", entries }]
      : [];
  return { ...finalize(ctx, sections), definitionMissing: true };
}

/** How many field values an entry subtree contains. */
export function countEntryFields(entries: OverviewEntry[]): number {
  let count = 0;
  for (const entry of entries) {
    if (entry.kind === "field") count += 1;
    else if (entry.kind === "group") count += countEntryFields(entry.entries);
    else {
      for (const row of entry.rows) count += countEntryFields(row.entries);
    }
  }
  return count;
}

const filterEntries = (
  entries: OverviewEntry[],
  query: string,
): OverviewEntry[] => {
  const out: OverviewEntry[] = [];
  for (const entry of entries) {
    if (entry.kind === "field") {
      if (entry.searchText.includes(query)) out.push(entry);
      continue;
    }
    if (entry.kind === "group") {
      const nested = filterEntries(entry.entries, query);
      if (nested.length > 0) out.push({ ...entry, entries: nested });
      continue;
    }
    const rows = entry.rows
      .map((row) => ({ ...row, entries: filterEntries(row.entries, query) }))
      .filter((row) => row.entries.length > 0);
    if (rows.length > 0) out.push({ ...entry, rows });
  }
  return out;
};

/** Narrow the model to entries whose label or value matches `query`. */
export function filterOverview(
  model: OverviewModel,
  query: string,
): OverviewModel {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return model;
  const sections = model.sections
    .map((section) => ({
      ...section,
      entries: filterEntries(section.entries, normalized),
    }))
    .filter((section) => section.entries.length > 0);
  return { ...model, sections };
}

/** Plain-text rendering of the overview, for the panel's copy button. */
export function overviewToText(model: OverviewModel): string {
  const lines: string[] = [];

  const writeEntries = (entries: OverviewEntry[], indent: string): void => {
    for (const entry of entries) {
      if (entry.kind === "field") {
        const label = entry.group
          ? `${entry.group} — ${entry.label}`
          : entry.label;
        lines.push(`${indent}${label}: ${entry.text}`);
        continue;
      }
      if (entry.kind === "group") {
        if (entry.label) lines.push(`${indent}${entry.label}:`);
        writeEntries(entry.entries, `${indent}  `);
        continue;
      }
      for (const row of entry.rows) {
        lines.push(`${indent}${row.title}:`);
        writeEntries(row.entries, `${indent}  `);
      }
    }
  };

  for (const section of model.sections) {
    lines.push(`## ${section.title}`);
    writeEntries(section.entries, "");
    lines.push("");
  }

  return lines.join("\n").trim();
}
