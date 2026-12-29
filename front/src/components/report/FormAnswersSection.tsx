"use client";

import { useEffect, useMemo, useState } from "react";
import { equipmentComponentById, isEmptyAnswer, resolvePath, walkNodes } from "@forms";
import type { AnswerTree, AnswerValue, FieldNode, FormDefinition } from "@forms";
import type { AttachmentDto, ReportDetailDoc } from "@/types/report-detail";
import { loadFormDefinitionMap } from "@/services/form-definition-cache";
import { attachmentIndex, resolveFileAnswer } from "@/services/answer-files";
import { PanelCard } from "@/components/patrol/ui";
import { SectionTitle } from "@/components/report/kit";
import { AnswerFileList } from "@/components/report/attachment-viewer";

/**
 * A non-accident report's answers, as the officer's own questions.
 *
 * `incident_report.form_answers` is the answer tree **verbatim** — keyed by node
 * key, repeatable nodes mapped to arrays of row objects. What it does not carry is
 * the Persian text of the questions, which lives only in the form definition.
 * So this walks the definition's tree alongside the answers with the shared
 * engine's `walkNodes`, which yields each field's concrete `instancePath`
 * (`vehicles[1].plate`) and its enclosing repeatable scope.
 *
 * Using the engine's own walker rather than flattening the answer object is what
 * makes a repeatable group readable: a flattened `{vehicles: [...]}` prints as one
 * opaque row, while the walk emits one labelled line per row, prefixed with the
 * group's `itemLabel` and the row number.
 *
 * ## Why the definition is fetched at all, and why it usually is not
 *
 * The labels are not in the report. They are fetched by
 * `loadFormDefinitionMap`, which caches **one** read per organization for the
 * session — and `OrgReportsView` already makes exactly that read to populate the
 * console's filter bar. Arriving here from the console therefore costs nothing.
 * A direct navigation to a detail URL costs one fetch, once.
 *
 * ## Degradation
 *
 * No definition — deleted, re-authored under a new id, or belonging to another
 * organization — and the section falls back to listing the answer tree's own
 * leaves with their raw keys. That is ugly, and it is honest: a fabricated label
 * would be worse than a visible key, because a wrong label reads as authoritative.
 */
export function FormAnswersSection({
  report,
  organizationId,
}: {
  report: ReportDetailDoc;
  organizationId?: string;
}) {
  const [definition, setDefinition] = useState<FormDefinition | undefined>();

  const formDefinitionId = report.form_definition_id;
  useEffect(() => {
    if (!organizationId || !formDefinitionId) return;
    let cancelled = false;
    void loadFormDefinitionMap(organizationId).then((byId) => {
      if (!cancelled) setDefinition(byId.get(formDefinitionId));
    });
    return () => {
      cancelled = true;
    };
  }, [organizationId, formDefinitionId]);

  const answers = report.form_answers as AnswerTree | undefined;
  const files = useMemo(() => attachmentIndex(report.attachments), [report.attachments]);

  const rows = useMemo(
    () => (definition && answers ? labelledRows(definition, answers, files) : []),
    [definition, answers, files],
  );

  const description = report.description?.trim();

  return (
    <PanelCard>
      <SectionTitle count={definition ? rows.length : undefined}>
        پاسخ‌های فرم
      </SectionTitle>

      {description && (
        <p className="mb-3 rounded-xl border border-line bg-surface-sunken p-3 text-sm leading-7 text-fg">
          {description}
        </p>
      )}

      {report.temporary_action && (
        <p className="tint-sky mb-3 rounded-xl border border-tint-border bg-tint-soft p-3 text-xs leading-6 text-tint-fg">
          اقدام موقت: {report.temporary_action}
        </p>
      )}

      {rows.length > 0 ? (
        <dl className="divide-y divide-line">
          {rows.map((row) => (
            <div key={row.path} className="flex flex-wrap gap-x-3 gap-y-1 py-2">
              <dt className="min-w-[9rem] text-xs text-fg-faint">
                {row.groupLabel && (
                  <span className="ml-1.5 text-fg-faint">{row.groupLabel}</span>
                )}
                {row.label}
              </dt>
              <dd className="flex-1 text-xs leading-6 text-fg">
                {row.text}
                {row.files && <AnswerFileList files={row.files} />}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <FallbackAnswers answers={answers} hasDefinition={Boolean(definition)} files={files} />
      )}
    </PanelCard>
  );
}

type AnswerRow = {
  path: string;
  label: string;
  groupLabel?: string;
  text: string;
  /** The files this answer refers to, when it refers to any. */
  files?: AttachmentDto[];
};

/** One labelled line per answered field, in the order the form asks them. */
function labelledRows(
  definition: FormDefinition,
  answers: AnswerTree,
  files: Map<string, AttachmentDto>,
): AnswerRow[] {
  const rows: AnswerRow[] = [];
  // `walkNodes` visits a field once per *instance*, so a two-row repeatable
  // yields two rows with distinct `instancePath`s — which is the key used here.
  walkNodes(definition, answers, (node, meta) => {
    if (node.kind !== "field") return;
    const field = node as FieldNode;
    const value = resolvePath(answers, meta.instancePath)[0];
    if (value === undefined || isEmptyAnswer(value)) return;

    const read = readAnswer(field, value, files);
    rows.push({
      path: meta.instancePath,
      label: field.label || field.key,
      groupLabel: groupLabel(meta.repeatable?.label, meta.rowIndex),
      text: read.text,
      files: read.files,
    });
  });
  return rows;
}

const groupLabel = (
  label: string | undefined,
  rowIndex: number | undefined,
): string | undefined =>
  label && rowIndex !== undefined ? `${label} ${rowIndex + 1} —` : undefined;

/**
 * The joined names of a resolved file answer.
 *
 * An `incident_report` has no `answer_names` the way `accident.dynamic_answers`
 * does, so the joined `attachments` record is the **only** source of a readable
 * name here. `—` when none of the files carry one, which is the same
 * show-something-honest rule the rest of the section follows.
 */
const fileNames = (files: AttachmentDto[]): string =>
  files
    .map((file) => file.name)
    .filter((name): name is string => Boolean(name))
    .join("، ") || "—";

/**
 * An answer, as text and — when it refers to any — as files.
 *
 * A `file` field stores the server ids of the files it holds, so resolving them
 * against `attachments` supplies both the viewer and the text; printing the raw
 * ids would put ObjectIds on the review screen, which is the one thing the join
 * exists to avoid. Every other leaf is left to `readValue` untouched.
 */
function readAnswer(
  field: FieldNode,
  value: AnswerValue,
  files: Map<string, AttachmentDto>,
): { text: string; files?: AttachmentDto[] } {
  const resolved = resolveFileAnswer(value, files);
  return resolved
    ? { text: fileNames(resolved), files: resolved }
    : { text: readValue(field, value) };
}

/**
 * An answer as text.
 *
 * A `select` stores its option *value*; the officer saw the option's *label*. The
 * definition carries both, so the label is what gets shown — otherwise a form
 * whose options are ids (`opt_a`, `opt_b`) renders as ids on the review screen.
 */
function readValue(field: FieldNode, value: AnswerValue): string {
  if (Array.isArray(value)) {
    const items = value
      .map((item) => optionLabel(field, item))
      .filter((text): text is string => text.length > 0);
    return items.length ? items.join("، ") : "—";
  }
  if (value !== null && typeof value === "object") {
    if (!Array.isArray(value) && field.type === "location") {
      const point = value as Record<string, unknown>;
      const lat = point.latitude ?? point.lat;
      const lng = point.longitude ?? point.lng;
      if (
        typeof lat === "number" && typeof lng === "number" &&
        Number.isFinite(lat) && Number.isFinite(lng)
      ) {
        return `${lat.toLocaleString("fa-IR", { maximumFractionDigits: 5 })}، ${
          lng.toLocaleString("fa-IR", { maximumFractionDigits: 5 })
        }`;
      }
    }
    // An unexpanded container: every child is empty, so there is nothing to say.
    return "—";
  }
  return optionLabel(field, value);
}

function optionLabel(field: FieldNode, value: AnswerValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return "—";
  const raw = String(value);
  if (field.options?.kind === "literal") {
    return field.options.items?.find((item) => item.value === raw)?.label ?? raw;
  }
  if (field.options?.kind === "catalog_components") {
    const found = equipmentComponentById(raw);
    if (found && !found.component.requires_custom_label) {
      return found.component.label;
    }
  }
  // Persian digits. A number is the common case for a `number` field, and
  // `String(1400)` would be the one Latin-numeral value on an otherwise Persian
  // page. Booleans are spelled out rather than stringified: `String(false)` reads
  // as "false" on a Persian screen. A boolean field's options are the literal
  // values «بله»/«خیر», so this only fires if one was stored as a real boolean.
  if (typeof value === "number") return value.toLocaleString("fa-IR");
  if (typeof value === "boolean") return value ? "بله" : "خیر";
  return raw;
}

/**
 * No definition to label against — list the tree's own leaves.
 *
 * Skips containers (an object with no scalar leaves is a group, and printing it as
 * `[object Object]` is noise), and flattens nested repeatables to
 * `key[0].field` so two rows of the same group stay distinguishable.
 */
function FallbackAnswers({
  answers,
  hasDefinition,
  files,
}: {
  answers?: AnswerTree;
  hasDefinition: boolean;
  files: Map<string, AttachmentDto>;
}) {
  const rows = useMemo(
    () => (answers ? rawLeaves(answers, files) : []),
    [answers, files],
  );

  if (!answers || rows.length === 0) {
    return (
      <p className="text-sm text-fg-faint">
        {hasDefinition
          ? "پاسخی برای این گزارش ثبت نشده است."
          : "برای این گزارش پاسخی ثبت نشده یا تعریف فرم در دسترس نیست."}
      </p>
    );
  }

  return (
    <>
      {!hasDefinition && (
        <p className="tint-amber mb-3 rounded-xl border border-tint-border bg-tint-soft p-3 text-xs leading-6 text-tint-fg">
          تعریف فرم این گزارش در دسترس نیست، بنابراین پاسخ‌ها با کلید خام نمایش داده
          می‌شوند.
        </p>
      )}
      <dl className="divide-y divide-line">
        {rows.map((row) => (
          <div key={row.path} className="flex flex-wrap gap-x-3 gap-y-1 py-2">
            <dt className="min-w-[9rem] text-xs text-fg-faint" dir="ltr">
              {row.path}
            </dt>
            <dd className="flex-1 text-xs leading-6 text-fg">
              {row.text}
              {row.files && <AnswerFileList files={row.files} />}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/**
 * The answer tree's own leaves, for a report with no usable definition.
 *
 * A `file` field is still recognised here, because recognising one is a
 * resolution rather than a lookup of the field's declared type — which is the
 * only reason a definition-less report can show its photos at all instead of
 * listing their ObjectIds.
 */
function rawLeaves(
  tree: AnswerTree,
  files: Map<string, AttachmentDto>,
  prefix = "",
): AnswerRow[] {
  const rows: AnswerRow[] = [];
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        const rowPath = `${path}[${index}]`;
        if (item !== null && typeof item === "object" && !Array.isArray(item)) {
          rows.push(...rawLeaves(item as AnswerTree, files, rowPath));
        } else if (item !== null && item !== undefined) {
          rows.push({ ...readLeaf(item, files), path: rowPath, label: key });
        }
      });
      continue;
    }
    if (value !== null && typeof value === "object") {
      const nested = rawLeaves(value as AnswerTree, files, path);
      // An object with no scalar leaves is a group node, not an answer.
      if (nested.length > 0) rows.push(...nested);
      continue;
    }
    if (value === null || value === undefined) continue;
    rows.push({ ...readLeaf(value, files), path, label: key });
  }
  return rows;
}

/** A definition-less leaf: resolved files carry their own names, as above. */
function readLeaf(
  value: unknown,
  files: Map<string, AttachmentDto>,
): { text: string; files?: AttachmentDto[] } {
  const resolved = resolveFileAnswer(value, files);
  return resolved
    ? { text: fileNames(resolved), files: resolved }
    : { text: String(value) };
}