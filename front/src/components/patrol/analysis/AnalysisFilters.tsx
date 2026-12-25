"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/atoms/Button";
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
    <aside className="rounded-2xl border border-line bg-surface/75 p-5 shadow-xl">
      <h3 className="text-sm font-semibold text-fg">فیلترهای تحلیل</h3>
      <p className="mt-1 text-xs leading-5 text-fg-faint">
        فیلترها در هر هشت تحلیل مشترک هستند.
      </p>

      <div className="mt-4 space-y-4">
        <h4 className="text-xs font-semibold text-fg-muted">فیلترهای اصلی</h4>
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

        <h4 className="text-xs font-semibold text-fg-muted">
          زمان ارسال گزارش
        </h4>
        {dateField("sendFrom")}
        {dateField("sendTo")}

        {analysis === "holiday" && (
          <>
            <h4 className="text-xs font-semibold text-fg-muted">
              تقویم تعطیلات
            </h4>
            <p className="text-xs leading-5 text-fg-faint">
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
              className={`${inputClasses} resize-none`}
            />
          </>
        )}

        {error && (
          <p role="alert" className="text-xs leading-5 text-danger-fg">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            size="sm"
            disabled={loading}
            onClick={handleApply}
          >
            اعمال فیلترها
          </Button>
          <Button variant="secondary" size="sm" onClick={onReset}>
            پاک کردن فیلترها
          </Button>
        </div>
      </div>
    </aside>
  );
}
