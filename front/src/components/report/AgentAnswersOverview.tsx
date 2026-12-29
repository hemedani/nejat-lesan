"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AnswerTree, FormDefinition } from "@forms";
import type { ReportDetailDoc, ReportSource } from "@/types/report-detail";
import { loadPatrolForm } from "@/services/patrol-form-cache";
import { attachmentIndex } from "@/services/answer-files";
import {
  buildDynamicOverview,
  buildFormOverview,
  buildRawOverview,
  countEntryFields,
  filterOverview,
  overviewToText,
  type EntryTone,
  type OverviewEntry,
  type OverviewField,
  type OverviewGroup,
  type OverviewModel,
  type OverviewRepeatable,
  type ReferenceOptionMap,
} from "@/services/agent-answers";
import { AnswerFileList } from "@/components/report/attachment-viewer";

/**
 * Everything the officer entered, in one glanceable panel below the documents.
 *
 * The report's own form steps (above) are the editing surface; this panel is
 * the reading surface. It turns `form_answers` — or legacy `dynamic_answers` —
 * into cards grouped by the form's steps, with repeatables rendered as nested
 * cards («وسیله نقلیه ۱» containing «راننده ۱»), colour-coded severity values,
 * inline file thumbnails, a search box that filters both labels and values, and
 * a copy-summary action for pasting the record elsewhere.
 */

const TONE_CLASSES: Record<EntryTone, string> = {
  danger: "tint-rose border-tint-border bg-tint-soft text-tint-fg",
  warn: "tint-amber border-tint-border bg-tint-soft text-tint-fg",
  success: "tint-emerald border-tint-border bg-tint-soft text-tint-fg",
  info: "tint-sky border-tint-border bg-tint-soft text-tint-fg",
};

const SECTION_ACCENTS = [
  {
    chip: "tint-sky border-tint-border bg-tint-soft text-tint-fg",
    dot: "bg-sky-400",
  },
  {
    chip: "tint-emerald border-tint-border bg-tint-soft text-tint-fg",
    dot: "bg-emerald-400",
  },
  {
    chip: "tint-amber border-tint-border bg-tint-soft text-tint-fg",
    dot: "bg-amber-400",
  },
  {
    chip: "tint-violet border-tint-border bg-tint-soft text-tint-fg",
    dot: "bg-violet-400",
  },
  {
    chip: "tint-rose border-tint-border bg-tint-soft text-tint-fg",
    dot: "bg-rose-400",
  },
  {
    chip: "tint-teal border-tint-border bg-tint-soft text-tint-fg",
    dot: "bg-teal-400",
  },
  {
    chip: "tint-indigo border-tint-border bg-tint-soft text-tint-fg",
    dot: "bg-indigo-400",
  },
  {
    chip: "tint-cyan border-tint-border bg-tint-soft text-tint-fg",
    dot: "bg-cyan-400",
  },
];

const faNum = (value: number): string => value.toLocaleString("fa-IR");

export function AgentAnswersOverview({
  report,
  source,
  organizationId,
}: {
  report: ReportDetailDoc;
  source: ReportSource;
  organizationId?: string;
}) {
  const formDefinitionId = report.form_definition_id;
  const orgId = organizationId ?? report.organization?._id;

  const [definition, setDefinition] = useState<FormDefinition | undefined>();
  const [referenceOptions, setReferenceOptions] = useState<
    ReferenceOptionMap | undefined
  >();
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (!formDefinitionId) return;
    let cancelled = false;
    setLoading(true);
    void loadPatrolForm({
      formKind: source,
      definitionId: formDefinitionId,
      orgId,
    })
      .then((payload) => {
        if (cancelled) return;
        if (payload?.form) {
          setDefinition(payload.form.definition as FormDefinition);
          setReferenceOptions(payload.options as ReferenceOptionMap);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [formDefinitionId, orgId, source]);

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  const answers = report.form_answers as AnswerTree | undefined;
  const hasFormAnswers = Boolean(answers && Object.keys(answers).length > 0);
  const files = useMemo(
    () => attachmentIndex(report.attachments),
    [report.attachments],
  );

  const model = useMemo<OverviewModel | undefined>(() => {
    if (definition && answers && hasFormAnswers) {
      return buildFormOverview(definition, answers, {
        files,
        referenceOptions,
      });
    }
    if (report.dynamic_answers && report.dynamic_answers.length > 0) {
      return buildDynamicOverview(report.dynamic_answers, files);
    }
    if (answers && hasFormAnswers) {
      return buildRawOverview(answers, files);
    }
    return undefined;
  }, [
    answers,
    definition,
    files,
    hasFormAnswers,
    referenceOptions,
    report.dynamic_answers,
  ]);

  const filtered = useMemo(
    () => (model ? filterOverview(model, query) : undefined),
    [model, query],
  );

  const searching = query.trim().length > 0;

  const toggleSection = (key: string) => {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const allCollapsed = Boolean(
    model &&
      model.sections.length > 0 &&
      model.sections.every((section) => collapsed.has(section.key)),
  );

  const toggleAll = () => {
    if (!model) return;
    setCollapsed(
      allCollapsed
        ? new Set()
        : new Set(model.sections.map((section) => section.key)),
    );
  };

  const jumpTo = (key: string) => {
    setCollapsed((previous) => {
      if (!previous.has(key)) return previous;
      const next = new Set(previous);
      next.delete(key);
      return next;
    });
    requestAnimationFrame(() => {
      sectionRefs.current[key]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  };

  const handleCopy = async () => {
    if (!model) return;
    const description = report.description?.trim();
    const temporaryAction = report.temporary_action
      ? `اقدام موقت: ${report.temporary_action}`
      : undefined;
    const text = [
      description,
      temporaryAction,
      overviewToText(model),
    ]
      .filter(Boolean)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable (permissions or insecure context) — the panel
      // still works; there is nothing useful to say about a failed copy.
    }
  };

  if (loading && formDefinitionId && !definition) {
    return (
      <section className="rounded-2xl border border-line bg-surface/75 p-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 animate-pulse rounded-xl bg-surface-hover" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-32 animate-pulse rounded bg-surface-hover" />
            <div className="h-2.5 w-56 animate-pulse rounded bg-surface-hover" />
          </div>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="h-20 animate-pulse rounded-xl bg-surface-sunken" />
          <div className="h-20 animate-pulse rounded-xl bg-surface-sunken" />
        </div>
      </section>
    );
  }

  if (!model) return null;

  const statTiles: Array<{ label: string; count: number }> = [
    { label: "پاسخ ثبت‌شده", count: model.fieldCount },
    ...model.stats,
    ...(model.fileCount > 0 ? [{ label: "مستند", count: model.fileCount }] : []),
  ];

  const description = report.description?.trim();

  return (
    <section
      className="overflow-hidden rounded-2xl border border-line bg-surface/75 shadow-xl"
      dir="rtl"
    >
      <div className="relative border-b border-line bg-gradient-to-l from-brand-soft via-surface to-surface px-4 py-4 sm:px-5">
        <div className="pointer-events-none absolute -left-16 -top-24 h-48 w-48 rounded-full bg-brand/10 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="tint-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-tint-border bg-tint-soft text-tint-fg">
              <ClipboardGlyph />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-fg">ثبت مأمور</h2>
                {model.severity && (
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${
                      model.severity.tone
                        ? TONE_CLASSES[model.severity.tone]
                        : "border-line bg-surface-sunken text-fg-muted"
                    }`}
                  >
                    شدت: {model.severity.label}
                  </span>
                )}
                <span className="rounded-full border border-line bg-surface-sunken px-2 py-0.5 text-[10px] text-fg-faint">
                  {faNum(model.fieldCount)} مورد ثبت‌شده
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-5 text-fg-muted">
                همه ورودی‌های مأمور در یک نگاه؛ برای ویرایش از بخش‌های بالا
                استفاده کنید.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!model.hasContent}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-sunken px-2.5 py-1.5 text-[11px] text-fg-muted transition hover:border-line-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
            >
              {copied ? <CheckGlyph /> : <CopyGlyph />}
              {copied ? "کپی شد" : "کپی خلاصه"}
            </button>
            {model.sections.length > 1 && (
              <button
                type="button"
                onClick={toggleAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-sunken px-2.5 py-1.5 text-[11px] text-fg-muted transition hover:border-line-strong hover:text-fg"
              >
                {allCollapsed ? "باز کردن همه" : "جمع کردن همه"}
              </button>
            )}
          </div>
        </div>

        {model.hasContent && statTiles.length > 0 && (
          <div className="relative mt-4 flex flex-wrap gap-2">
            {statTiles.map((tile) => (
              <div
                key={tile.label}
                className="flex min-w-[6.5rem] items-center gap-2.5 rounded-xl border border-line bg-surface-sunken/80 px-3 py-2"
              >
                <span className="text-base font-bold leading-none text-fg">
                  {faNum(tile.count)}
                </span>
                <span className="text-[10px] leading-4 text-fg-faint">
                  {tile.label}
                </span>
              </div>
            ))}
          </div>
        )}

        {model.hasContent && (
          <div className="relative mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-faint">
                <SearchGlyph />
              </span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="جستجو در پاسخ‌ها…"
                className="w-full rounded-xl border border-line bg-surface-sunken py-2 pl-8 pr-9 text-xs text-fg placeholder:text-fg-faint focus:border-line-focus focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="پاک کردن جستجو"
                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-fg-faint transition hover:text-fg"
                >
                  <CloseGlyph />
                </button>
              )}
            </div>
            <div className="flex flex-1 flex-wrap gap-1.5">
              {filtered?.sections.map((section, index) => {
                const accent = SECTION_ACCENTS[index % SECTION_ACCENTS.length];
                return (
                  <button
                    key={section.key}
                    type="button"
                    onClick={() => jumpTo(section.key)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-sunken px-2.5 py-1 text-[11px] text-fg-muted transition hover:border-line-strong hover:text-fg"
                  >
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${accent.dot}`}
                    />
                    {section.title}
                    <span className="text-[10px] text-fg-faint">
                      {faNum(countEntryFields(section.entries))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3 p-4 sm:p-5">
        {(description || report.temporary_action) && (
          <div className="space-y-2">
            {description && (
              <p className="rounded-xl border border-line bg-surface-sunken p-3 text-xs leading-6 text-fg">
                {description}
              </p>
            )}
            {report.temporary_action && (
              <p className="tint-amber rounded-xl border border-tint-border bg-tint-soft p-3 text-xs leading-6 text-tint-fg">
                اقدام موقت: {report.temporary_action}
              </p>
            )}
          </div>
        )}

        {model.definitionMissing && (
          <p className="tint-amber rounded-xl border border-tint-border bg-tint-soft p-3 text-[11px] leading-6 text-tint-fg">
            تعریف فرم این گزارش در دسترس نیست، بنابراین پاسخ‌ها با کلید خام
            نمایش داده می‌شوند.
          </p>
        )}

        {!model.hasContent ? (
          <p className="rounded-xl border border-dashed border-line bg-surface-sunken p-6 text-center text-xs text-fg-faint">
            مأموری برای این گزارش ورودی ثبت نکرده است.
          </p>
        ) : filtered && filtered.sections.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-surface-sunken p-6 text-center text-xs text-fg-faint">
            نتیجه‌ای برای «{query.trim()}» یافت نشد.
            <button
              type="button"
              onClick={() => setQuery("")}
              className="mx-auto mt-2 block text-brand-fg transition hover:underline"
            >
              پاک کردن جستجو
            </button>
          </div>
        ) : (
          filtered?.sections.map((section, index) => {
            const accent = SECTION_ACCENTS[index % SECTION_ACCENTS.length];
            const open = searching || !collapsed.has(section.key);
            return (
              <article
                key={section.key}
                ref={(node) => {
                  sectionRefs.current[section.key] = node;
                }}
                className="scroll-mt-4 overflow-hidden rounded-2xl border border-line bg-surface-sunken/40"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!searching) toggleSection(section.key);
                  }}
                  aria-expanded={open}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-right transition hover:bg-surface-hover"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold ${accent.chip}`}
                    >
                      {faNum(index + 1)}
                    </span>
                    <span className="truncate text-xs font-semibold text-fg">
                      {section.title}
                    </span>
                    <span className="shrink-0 rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] text-fg-faint">
                      {faNum(countEntryFields(section.entries))} مورد
                    </span>
                  </span>
                  {!searching && <ChevronGlyph open={open} />}
                </button>
                {open && (
                  <div className="border-t border-line/70 px-3 py-3 sm:px-4">
                    <EntriesView entries={section.entries} depth={0} />
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}

function EntriesView({
  entries,
  depth,
}: {
  entries: OverviewEntry[];
  depth: number;
}) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {entries.map((entry) => {
        if (entry.kind === "field") {
          return <FieldTile key={entry.key} field={entry} />;
        }
        if (entry.kind === "group") {
          return <GroupBlock key={entry.key} group={entry} depth={depth} />;
        }
        return (
          <RepeatableBlock
            key={entry.key}
            repeatable={entry}
            depth={depth}
          />
        );
      })}
    </div>
  );
}

function FieldTile({ field }: { field: OverviewField }) {
  const fullWidth = Boolean(field.files?.length) || Boolean(field.multiline);

  return (
    <div
      className={`rounded-xl border border-line/70 bg-surface/80 px-3 py-2 ${
        fullWidth ? "sm:col-span-2 xl:col-span-3" : ""
      }`}
    >
      <p className="flex flex-wrap items-center gap-1.5 text-[10px] leading-5 text-fg-faint">
        {field.group && (
          <span className="rounded-md bg-surface-sunken px-1.5 py-0.5 text-[9px] text-fg-muted">
            {field.group}
          </span>
        )}
        <span>{field.label}</span>
      </p>
      {field.files?.length ? (
        <div className="mt-0.5">
          <AnswerFileList files={field.files} />
        </div>
      ) : field.tone ? (
        <p className="mt-1">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${TONE_CLASSES[field.tone]}`}
          >
            {field.text}
          </span>
        </p>
      ) : (
        <p
          className={`mt-0.5 text-xs leading-6 text-fg ${
            field.multiline ? "whitespace-pre-line" : "font-medium"
          } ${field.ltr ? "text-right" : ""}`}
          dir={field.ltr ? "ltr" : undefined}
        >
          {field.text}
        </p>
      )}
    </div>
  );
}

function GroupBlock({
  group,
  depth,
}: {
  group: OverviewGroup;
  depth: number;
}) {
  return (
    <div className="rounded-xl border border-line/70 bg-surface/60 p-3 sm:col-span-2 xl:col-span-3">
      {group.label && (
        <p className="mb-2 text-[11px] font-semibold text-fg-muted">
          {group.label}
        </p>
      )}
      <EntriesView entries={group.entries} depth={depth + 1} />
    </div>
  );
}

function RepeatableBlock({
  repeatable,
  depth,
}: {
  repeatable: OverviewRepeatable;
  depth: number;
}) {
  return (
    <div
      className={`space-y-2 sm:col-span-2 xl:col-span-3 ${
        depth > 0 ? "border-r-2 border-brand/25 pr-2 sm:pr-3" : ""
      }`}
    >
      {depth === 0 && (
        <div className="flex items-center gap-2 text-[11px] text-fg-faint">
          <span className="h-1.5 w-1.5 rounded-full bg-brand" />
          <span>{repeatable.label}</span>
          <span className="rounded-full bg-surface-sunken px-2 py-0.5 text-[10px]">
            {faNum(repeatable.rows.length)} مورد
          </span>
        </div>
      )}
      {repeatable.rows.map((row, index) => (
        <div
          key={row.key}
          className="overflow-hidden rounded-xl border border-line bg-surface/75"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line/70 bg-surface-sunken/50 px-3 py-2">
            <span className="flex items-center gap-2 text-[11px] font-semibold text-fg">
              <span className="tint-blue flex h-5 w-5 items-center justify-center rounded-md border border-tint-border bg-tint-soft text-[10px] text-tint-fg">
                {faNum(index + 1)}
              </span>
              {row.title}
            </span>
            <span className="text-[10px] text-fg-faint">
              {faNum(countEntryFields(row.entries))} مورد
            </span>
          </div>
          <div className="p-3">
            <EntriesView entries={row.entries} depth={depth + 1} />
          </div>
        </div>
      ))}
    </div>
  );
}

function ClipboardGlyph() {
  return (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.7}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 4.5h6a1.5 1.5 0 011.5 1.5v.5h1A1.5 1.5 0 0119 8v10.5a1.5 1.5 0 01-1.5 1.5h-11A1.5 1.5 0 015 18.5V8a1.5 1.5 0 011.5-1.5h1V6A1.5 1.5 0 019 4.5z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8.5 11.5h7M8.5 15h4.5"
      />
    </svg>
  );
}

function SearchGlyph() {
  return (
    <svg
      className="h-3.5 w-3.5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <circle cx="11" cy="11" r="6.5" />
      <path strokeLinecap="round" d="M16 16l4 4" />
    </svg>
  );
}

function CloseGlyph() {
  return (
    <svg
      className="h-3.5 w-3.5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function CopyGlyph() {
  return (
    <svg
      className="h-3.5 w-3.5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.8}
    >
      <rect x="9" y="9" width="10" height="10" rx="2" />
      <path strokeLinecap="round" d="M5 15V7a2 2 0 012-2h8" />
    </svg>
  );
}

function CheckGlyph() {
  return (
    <svg
      className="h-3.5 w-3.5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function ChevronGlyph({ open }: { open: boolean }) {
  return (
    <svg
      className={`h-4 w-4 shrink-0 text-fg-faint transition-transform ${
        open ? "rotate-180" : ""
      }`}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
    </svg>
  );
}
