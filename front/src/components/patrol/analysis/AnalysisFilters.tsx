"use client";

import { useEffect, useState } from "react";

import MyInput from "@/components/atoms/MyInput";
import type { OversightAnalysisKey } from "@/services/report-sources";
import {
  ANALYSIS_CHOICES,
  analysisHolidayText,
  normalizeAnalysisFilters,
  parseAnalysisHolidays,
  validateAnalysisFilters,
  type AnalysisFilterValues,
} from "@/utils/review-analysis";

const inputClasses =
  "w-full rounded-xl border border-line bg-surface-sunken px-3 py-2.5 text-sm text-fg outline-none placeholder:text-fg-faint transition-colors duration-200 hover:border-line-strong focus:border-line-focus";

const DATE_FIELDS: Array<{
  key: "dateFrom" | "dateTo" | "sendFrom" | "sendTo";
  label: string;
}> = [
  { key: "dateFrom", label: "تاریخ شروع تصادف" },
  { key: "dateTo", label: "تاریخ پایان تصادف" },
  { key: "sendFrom", label: "از تاریخ ارسال" },
  { key: "sendTo", label: "تا تاریخ ارسال" },
];

function DateField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value?: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-fg-muted">
        {label}
      </label>
      <input
        id={id}
        dir="ltr"
        inputMode="numeric"
        placeholder="۱۴۰۵/۰۱/۰۱"
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        className={inputClasses}
      />
    </div>
  );
}

function SelectField({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value?: string;
  options: Array<{ value: string; label: string }>;
  onChange: (next: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-fg-muted">
        {label}
      </label>
      <select
        id={id}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        className={inputClasses}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function AnalysisFilters({
  analysis,
  filters,
  holidayText,
  officerOptions,
  officerError,
  loading,
  onApply,
  onReset,
}: {
  analysis: OversightAnalysisKey;
  filters: AnalysisFilterValues;
  holidayText: string;
  officerOptions: Array<{ value: string; label: string }>;
  officerError: boolean;
  loading: boolean;
  onApply: (
    next: AnalysisFilterValues,
    holidays: string[],
    holidayText: string,
  ) => void;
  onReset: () => void;
}) {
  const [draft, setDraft] = useState<AnalysisFilterValues>(filters);
  const [holidayDraft, setHolidayDraft] = useState(holidayText);
  const [error, setError] = useState<string | null>(null);

  // Re-initialise the draft whenever the applied filters change (apply/reset),
  // so an un-applied edit never survives a reset or a panel remount.
  useEffect(() => {
    setDraft(filters);
    setHolidayDraft(holidayText);
    setError(null);
  }, [filters, holidayText]);

  const setField = (key: keyof AnalysisFilterValues, value: string) => {
    setDraft((previous) => ({ ...previous, [key]: value || undefined }));
  };

  const handleApply = () => {
    const validation = validateAnalysisFilters(draft, holidayDraft);
    if (validation) {
      setError(validation);
      return;
    }
    setError(null);
    const parsed = parseAnalysisHolidays(holidayDraft);
    onApply(
      normalizeAnalysisFilters(draft),
      parsed.dates,
      analysisHolidayText(parsed.dates),
    );
  };

  const dateField = (key: "dateFrom" | "dateTo" | "sendFrom" | "sendTo") => {
    const field = DATE_FIELDS.find((entry) => entry.key === key)!;
    return (
      <DateField
        key={key}
        id={`an-${key}`}
        label={field.label}
        value={draft[key]}
        onChange={(value) => setField(key, value)}
      />
    );
  };

  return (
    <aside className="bg-canvas border border-line rounded-lg shadow-sm">
      <div className="p-6 border-b border-line">
        <h2 className="text-xl font-bold text-fg">فیلترهای تحلیل</h2>
        <p className="text-sm text-fg-muted mt-1">
          فیلترها در هر هشت تحلیل مشترک هستند.
        </p>
      </div>

      <div className="p-6 space-y-6">
        <div className="bg-surface rounded-lg p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-fg mb-4 border-b border-line pb-2">
            فیلترهای اصلی
          </h3>
          <div className="space-y-4">
            {dateField("dateFrom")}
            {dateField("dateTo")}
            <MyInput
              name="an-number"
              label="شماره گزارش"
              placeholder="شماره گزارش را وارد کنید"
              value={draft.number ?? ""}
              onValueChange={(next) => setField("number", next)}
            />

            {ANALYSIS_CHOICES.map((choice) => {
              const current = draft[choice.key];
              const baseOptions = choice.key === "officerId"
                ? officerOptions
                : choice.options;
              const options = [{ value: "", label: "همه" }, ...baseOptions];
              if (
                choice.key === "officerId" &&
                current &&
                !options.some((option) => option.value === current)
              ) {
                options.push({ value: current, label: current });
              }
              return (
                <div key={choice.key} className="space-y-1">
                  <SelectField
                    id={`an-${choice.key}`}
                    label={choice.label}
                    value={current}
                    options={options}
                    onChange={(value) => setField(choice.key, value)}
                  />
                  {choice.key === "officerId" && officerError && (
                    <p className="text-xs text-warning-fg">
                      فهرست مأموران گشت خوانده نشد؛ گزینه‌های انتخابی حفظ می‌شوند.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-surface rounded-lg p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-fg mb-4 border-b border-line pb-2">
            زمان ارسال گزارش
          </h3>
          <div className="space-y-4">
            {dateField("sendFrom")}
            {dateField("sendTo")}
          </div>
        </div>

        {analysis === "holiday" && (
          <div className="bg-surface rounded-lg p-4 shadow-sm">
            <h3 className="text-sm font-semibold text-fg mb-4 border-b border-line pb-2">
              تقویم تعطیلات
            </h3>
            <p className="text-xs leading-5 text-fg-muted">
              جمعه‌ها خودکار تعطیل محسوب می‌شوند. تاریخ سایر تعطیلات رسمیِ
              تأییدشده را وارد کنید (هر خط یک تاریخ شمسی).
            </p>
            <textarea
              id="an-holidays"
              dir="ltr"
              rows={4}
              placeholder="۱۴۰۵/۰۱/۰۱"
              value={holidayDraft}
              onChange={(event) => setHolidayDraft(event.target.value)}
              className={`${inputClasses} mt-3 resize-none`}
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs leading-5 text-danger-fg">
            {error}
          </p>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={loading}
            onClick={handleApply}
            className="w-full bg-brand text-on-brand py-3 px-4 rounded-lg font-medium hover:bg-brand-hover focus:ring-2 focus:ring-brand focus:ring-offset-2 focus:ring-offset-canvas transition-colors disabled:opacity-60"
          >
            اعمال فیلترها
          </button>
          <button
            type="button"
            onClick={onReset}
            className="w-full bg-surface-sunken text-fg py-3 px-4 rounded-lg font-medium hover:bg-line focus:ring-2 focus:ring-line-focus focus:ring-offset-2 focus:ring-offset-canvas transition-colors"
          >
            پاک کردن فیلترها
          </button>
        </div>
      </div>
    </aside>
  );
}
