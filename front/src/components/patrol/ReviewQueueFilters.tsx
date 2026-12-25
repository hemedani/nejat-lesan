"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { gets as getCollisionTypes } from "@/app/actions/collision_type/gets";
import { getPatrolOfficers } from "@/app/actions/user/getPatrolOfficers";
import { Button } from "@/components/atoms/Button";
import MyInput from "@/components/atoms/MyInput";
import { FilterPill } from "@/components/org/FilterPill";
import { PatrolDateField } from "@/components/patrol/PatrolDateField";
import { reviewStatusMeta } from "@/utils/patrol-status";
import { unwrapApiResponse } from "@/utils/api-response";
import {
  REVIEW_ARCHIVE_STATUSES,
  REVIEW_DATE_PRESET_OPTIONS,
  REVIEW_QUEUE_STATUSES,
  validateReviewDateFilters,
  type ReviewCenterFilters,
  type ReviewCenterMode,
  type ReviewDatePreset,
} from "@/utils/review-queue";
import type { ReviewStatus } from "@/types/patrol";

type FilterOption = { value: string; label: string };

const ACCIDENT_TYPE_OPTIONS: FilterOption[] = [
  { value: "فوتی", label: "فوتی" },
  { value: "جرحی", label: "جرحی" },
  { value: "خسارتی", label: "خسارتی" },
];

const DIRECTION_OPTIONS: FilterOption[] = [
  { value: "", label: "همه جهت‌ها" },
  { value: "WEST", label: "اهواز به بندر امام" },
  { value: "EAST", label: "بندر امام به اهواز" },
];

const toggle = <T,>(list: T[] | undefined, value: T): T[] | undefined => {
  const current = list ?? [];
  const next = current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value];
  return next.length > 0 ? next : undefined;
};

const hasActiveFilters = (
  value: ReviewCenterFilters,
  shapeActive: boolean,
): boolean =>
  Boolean(
    value.status ||
      value.search ||
      value.number ||
      value.dateFrom ||
      value.dateTo ||
      value.sendFrom ||
      value.sendTo ||
      value.eventPreset ||
      value.sendPreset ||
      value.groupKeys?.length ||
      value.accidentTypes?.length ||
      value.collisionTypes?.length ||
      value.officerIds?.length ||
      value.travelDirection ||
      shapeActive,
  );

const toRows = (response: unknown): Array<Record<string, unknown>> => {
  const body = unwrapApiResponse<unknown>(response);
  if (Array.isArray(body)) return body as Array<Record<string, unknown>>;
  if (body && typeof body === "object") {
    const rows = (body as { rows?: unknown }).rows;
    if (Array.isArray(rows)) return rows as Array<Record<string, unknown>>;
  }
  return [];
};

export function ReviewQueueFilters({
  mode,
  value,
  counts,
  forms,
  loading,
  onChange,
  onReset,
  formsError = false,
  onShapeReset,
  shapeActive = false,
}: {
  mode: ReviewCenterMode;
  value: ReviewCenterFilters;
  counts: Record<string, number>;
  forms: Array<{ groupKey: string; title: string; icon?: string }>;
  loading: boolean;
  onChange: (next: ReviewCenterFilters) => void;
  onReset: () => void;
  formsError?: boolean;
  onShapeReset?: () => void;
  shapeActive?: boolean;
}) {
  const [numberDraft, setNumberDraft] = useState(value.number ?? "");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [collisionOptions, setCollisionOptions] = useState<FilterOption[]>([]);
  const [collisionError, setCollisionError] = useState(false);
  const [officerOptions, setOfficerOptions] = useState<FilterOption[]>([]);
  const [officerError, setOfficerError] = useState(false);

  useEffect(() => {
    if (
      typeof document !== "undefined" &&
      document.activeElement?.id === "review-number"
    ) {
      return;
    }
    setNumberDraft(value.number ?? "");
  }, [value.number]);

  useEffect(() => {
    let cancelled = false;

    void getCollisionTypes({
      set: { page: 1, limit: 200 },
      get: { _id: 1, name: 1 },
    })
      .then((response) => {
        if (cancelled) return;
        const options: FilterOption[] = [];
        for (const row of toRows(response)) {
          const id = row._id;
          const name = row.name;
          if (typeof id === "string" && typeof name === "string" && name.trim()) {
            options.push({ value: id, label: name });
          }
        }
        setCollisionOptions(options);
      })
      .catch(() => {
        if (!cancelled) setCollisionError(true);
      });

    void getPatrolOfficers({
      set: { page: 1, limit: 200, is_active: true },
      get: { _id: 1, first_name: 1, last_name: 1, personnel_code: 1 },
    })
      .then((response) => {
        if (cancelled) return;
        const options: FilterOption[] = [];
        for (const row of toRows(response)) {
          const id = row._id;
          if (typeof id !== "string") continue;
          const fullName = [row.first_name, row.last_name]
            .filter((part): part is string => typeof part === "string" && Boolean(part.trim()))
            .join(" ")
            .trim();
          const code =
            typeof row.personnel_code === "string"
              ? row.personnel_code.trim()
              : "";
          const label = fullName
            ? code
              ? `${fullName} (${code})`
              : fullName
            : code || id;
          options.push({ value: id, label });
        }
        setOfficerOptions(options);
      })
      .catch(() => {
        if (!cancelled) setOfficerError(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const statuses =
    mode === "archive" ? REVIEW_ARCHIVE_STATUSES : REVIEW_QUEUE_STATUSES;
  const countOf = (status: ReviewStatus): number => counts[status] ?? 0;
  const allCount = statuses.reduce((sum, status) => sum + countOf(status), 0);
  const groupKeys = value.groupKeys ?? [];
  const warnings = useMemo(() => validateReviewDateFilters(value), [value]);
  const warningText = warnings.map((warning) => warning.message).join(" ");

  const change = (next: ReviewCenterFilters) => onChange(next);

  const handleReset = () => {
    onReset();
    onShapeReset?.();
    setNumberDraft("");
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        const input = document.getElementById("review-number");
        if (input instanceof HTMLInputElement) input.focus();
      });
    }
  };

  return (
    <section
      aria-busy={loading}
      className="mb-5 rounded-2xl border border-line bg-surface/75 p-5 transition-opacity"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-fg">فیلترها</h2>
        <Button
          variant="neutral"
          size="sm"
          disabled={!hasActiveFilters(value, shapeActive)}
          onClick={handleReset}
        >
          پاک‌کردن فیلترها
        </Button>
      </div>

      <div className="space-y-5">
        {mode !== "map" && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatusCard
              active={!value.status}
              label="همه"
              count={allCount}
              onClick={() => change({ ...value, status: undefined })}
            />
            {statuses.map((status) => (
              <StatusCard
                key={status}
                active={value.status === status}
                label={reviewStatusMeta[status].label}
                count={countOf(status)}
                onClick={() => change({ ...value, status })}
              />
            ))}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <MyInput
            type="search"
            name="review-number"
            label="شماره گزارش"
            placeholder="شماره گزارش را وارد کنید"
            value={numberDraft}
            onValueChange={(next) => {
              setNumberDraft(next);
              change({ ...value, number: next || undefined });
            }}
          />

          <MultiSelectMenu
            id="filter-accident-types"
            label="نوع تصادف"
            options={ACCIDENT_TYPE_OPTIONS}
            selected={value.accidentTypes ?? []}
            onChange={(selected) =>
              change({ ...value, accidentTypes: selected })
            }
          />

          <MultiSelectMenu
            id="filter-collision-types"
            label="نوع برخورد"
            options={collisionOptions}
            selected={value.collisionTypes ?? []}
            onChange={(selected) =>
              change({ ...value, collisionTypes: selected })
            }
            errorNote={
              collisionError
                ? "فهرست نوع برخورد خوانده نشد؛ گزینه‌های انتخابی حفظ می‌شوند."
                : undefined
            }
          />

          <MultiSelectMenu
            id="filter-officers"
            label="مأمور گشت"
            options={officerOptions}
            selected={value.officerIds ?? []}
            onChange={(selected) => change({ ...value, officerIds: selected })}
            errorNote={
              officerError
                ? "فهرست مأموران گشت خوانده نشد؛ گزینه‌های انتخابی حفظ می‌شوند."
                : undefined
            }
          />

          <FilterSelect
            id="filter-direction"
            label="جهت آزادراه"
            value={value.travelDirection ?? ""}
            options={DIRECTION_OPTIONS}
            onChange={(next) =>
              change({
                ...value,
                travelDirection:
                  next === "WEST" || next === "EAST" ? next : undefined,
              })
            }
          />
        </div>

        {mode !== "map" && (
          <div>
            <p className="mb-2 text-xs text-fg-faint">نوع گزارش</p>
            <div className="flex flex-wrap items-center gap-2">
              <FilterPill
                active={groupKeys.length === 0}
                label="همه"
                onClick={() => change({ ...value, groupKeys: undefined })}
              />
              <FilterPill
                active={groupKeys.includes("accident")}
                label="تصادف"
                onClick={() =>
                  change({
                    ...value,
                    groupKeys: toggle(value.groupKeys, "accident"),
                  })
                }
              />
              {forms.map((form) => (
                <FilterPill
                  key={form.groupKey}
                  active={groupKeys.includes(form.groupKey)}
                  icon={form.icon}
                  label={form.title}
                  onClick={() =>
                    change({
                      ...value,
                      groupKeys: toggle(value.groupKeys, form.groupKey),
                    })
                  }
                />
              ))}
            </div>
            {formsError && (
              <p className="mt-2 text-xs text-warning-fg">
                فهرست فرم‌های این سازمان خوانده نشد؛ فیلتر نوع گزارش فعلاً فقط تصادف را
                پیشنهاد می‌کند.
              </p>
            )}
          </div>
        )}

        <div>
          <button
            type="button"
            aria-expanded={advancedOpen}
            aria-controls="advanced-filters"
            onClick={() => setAdvancedOpen((open) => !open)}
            className="inline-flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-xs font-medium text-fg hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            بازه‌های زمانی
            <span aria-hidden="true">{advancedOpen ? "−" : "+"}</span>
          </button>

          {advancedOpen && (
            <div
              id="advanced-filters"
              className="mt-3 grid gap-4 md:grid-cols-2"
            >
              <fieldset className="rounded-xl border border-line bg-surface-sunken/60 p-3">
                <legend className="px-1 text-xs font-semibold text-fg">
                  تاریخ وقوع
                </legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  <PatrolDateField
                    name="eventFrom"
                    label="از تاریخ"
                    value={value.dateFrom}
                    onChange={(next) =>
                      change({ ...value, dateFrom: next || undefined })
                    }
                  />
                  <PatrolDateField
                    name="eventTo"
                    label="تا تاریخ"
                    value={value.dateTo}
                    onChange={(next) =>
                      change({ ...value, dateTo: next || undefined })
                    }
                  />
                  <FilterSelect
                    id="eventPreset"
                    label="بازه زمانی"
                    value={value.eventPreset ?? ""}
                    options={REVIEW_DATE_PRESET_OPTIONS.map((option) => ({
                      value: option.value ?? "",
                      label: option.label,
                    }))}
                    onChange={(next) =>
                      change({
                        ...value,
                        eventPreset: (next || undefined) as
                          | ReviewDatePreset
                          | undefined,
                      })
                    }
                  />
                </div>
              </fieldset>

              <fieldset className="rounded-xl border border-line bg-surface-sunken/60 p-3">
                <legend className="px-1 text-xs font-semibold text-fg">
                  تاریخ ارسال
                </legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  <PatrolDateField
                    name="sendFrom"
                    label="از تاریخ"
                    value={value.sendFrom}
                    onChange={(next) =>
                      change({ ...value, sendFrom: next || undefined })
                    }
                  />
                  <PatrolDateField
                    name="sendTo"
                    label="تا تاریخ"
                    value={value.sendTo}
                    onChange={(next) =>
                      change({ ...value, sendTo: next || undefined })
                    }
                  />
                  <FilterSelect
                    id="sendPreset"
                    label="بازه زمانی"
                    value={value.sendPreset ?? ""}
                    options={REVIEW_DATE_PRESET_OPTIONS.map((option) => ({
                      value: option.value ?? "",
                      label: option.label,
                    }))}
                    onChange={(next) =>
                      change({
                        ...value,
                        sendPreset: (next || undefined) as
                          | ReviewDatePreset
                          | undefined,
                      })
                    }
                  />
                </div>
              </fieldset>
            </div>
          )}

          <p
            id="date-filter-warning"
            role="status"
            className={`mt-2 min-h-5 text-xs text-danger-fg ${
              warningText ? "" : "sr-only"
            }`}
          >
            {warningText}
          </p>
        </div>
      </div>
    </section>
  );
}

function MultiSelectMenu({
  id,
  label,
  options,
  selected,
  onChange,
  errorNote,
}: {
  id: string;
  label: string;
  options: FilterOption[];
  selected: string[];
  onChange: (selected: string[] | undefined) => void;
  errorNote?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const mergedOptions = useMemo(() => {
    const byValue = new Map<string, string>();
    for (const option of options) byValue.set(option.value, option.label);
    for (const value of selected) {
      if (!byValue.has(value)) byValue.set(value, value);
    }
    return Array.from(byValue, ([value, optionLabel]) => ({
      value,
      label: optionLabel,
    }));
  }, [options, selected]);

  const selectedOptions = mergedOptions.filter((option) =>
    selected.includes(option.value),
  );
  const summary =
    selectedOptions.length === 0
      ? "همه"
      : selectedOptions.length === 1
        ? selectedOptions[0].label
        : `${selectedOptions.length.toLocaleString("fa-IR")} انتخاب`;

  const toggleValue = (optionValue: string) => {
    const next = selected.includes(optionValue)
      ? selected.filter((item) => item !== optionValue)
      : [...selected, optionValue];
    onChange(next.length > 0 ? next : undefined);
  };

  return (
    <div ref={containerRef} className="relative">
      <p className="mb-2 text-sm font-medium text-fg-muted">{label}</p>
      <button
        id={id}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`${label}، ${summary}`}
        onClick={() => setOpen((current) => !current)}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-surface-sunken px-3 py-2.5 text-right text-sm transition ${
          selected.length > 0
            ? "tint-brand border-tint-border text-tint-fg"
            : "border-line text-fg hover:border-line-strong"
        } focus:outline-none focus-visible:ring-2 focus-visible:ring-brand`}
      >
        <span className="truncate">{summary}</span>
        <span aria-hidden="true" className="text-xs text-fg-faint">
          ▾
        </span>
      </button>
      {errorNote && (
        <p className="mt-1 text-[11px] leading-5 text-warning-fg">{errorNote}</p>
      )}
      {open && (
        <div
          role="group"
          aria-label={label}
          className="absolute z-[3000] mt-1 max-h-64 w-full min-w-56 overflow-y-auto rounded-xl border border-line bg-surface-raised p-2 shadow-xl"
        >
          <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-fg hover:bg-surface-hover">
            <input
              type="checkbox"
              checked={selected.length === 0}
              onChange={() => onChange(undefined)}
            />
            <span>همه</span>
          </label>
          {mergedOptions.map((option) => (
            <label
              key={option.value}
              className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-fg hover:bg-surface-hover"
            >
              <input
                type="checkbox"
                checked={selected.includes(option.value)}
                onChange={() => toggleValue(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
          {errorNote && (
            <p className="mt-1 px-2 py-1 text-[11px] leading-5 text-warning-fg">
              {errorNote}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function FilterSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-fg-muted">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-line bg-surface-sunken px-3 py-2.5 text-sm text-fg focus:border-line-focus focus:outline-none"
      >
        {options.map((option) => (
          <option key={option.value || "all"} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function StatusCard({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-xl border p-3 text-right transition focus:outline-none focus:ring-2 focus:ring-brand/50 ${
        active
          ? "tint-brand border-tint-border bg-tint-soft text-tint-fg"
          : "border-line bg-surface-sunken text-fg-muted hover:bg-surface-hover hover:text-fg"
      }`}
    >
      <span className="block text-[11px]">{label}</span>
      <span className="mt-1 block text-lg font-bold">
        {count.toLocaleString("fa-IR")}
      </span>
    </button>
  );
}
