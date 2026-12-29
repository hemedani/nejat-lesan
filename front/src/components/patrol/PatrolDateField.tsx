"use client";

import { useEffect, useRef, useState } from "react";
import DatePicker from "react-multi-date-picker";
import type { Value } from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import { formatJalaliInput, parseJalaliInput, type CivilDate } from "@/utils/review-queue";

type PatrolDateFieldProps = {
  name: string;
  label: string;
  value?: string;
  onChange: (value?: string) => void;
  placeholder?: string;
  disabled?: boolean;
};

const gregorianCivil = (value: Date): CivilDate | null => {
  if (Number.isNaN(value.getTime())) return null;
  return {
    year: value.getFullYear(),
    month: value.getMonth() + 1,
    day: value.getDate(),
  };
};

const toGregorianCivil = (date: Value): CivilDate | null => {
  if (date == null || Array.isArray(date)) return null;
  if (date instanceof Date) return gregorianCivil(date);
  if (typeof date === "number" || typeof date === "string") {
    return gregorianCivil(new Date(date));
  }
  if (typeof date === "object" && "toDate" in date) {
    const candidate = date as { toDate?: () => Date };
    if (typeof candidate.toDate === "function") {
      const jsDate = candidate.toDate();
      if (jsDate instanceof Date) return gregorianCivil(jsDate);
    }
  }
  return null;
};

export function PatrolDateField({
  name,
  label,
  value,
  onChange,
  placeholder = "۱۴۰۵/۰۸/۲۸",
  disabled = false,
}: PatrolDateFieldProps) {
  const [draft, setDraft] = useState(value ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (document.activeElement !== inputRef.current) {
      setDraft(value ?? "");
    }
  }, [value]);

  const parsed = parseJalaliInput(draft);
  const pickerValue = parsed
    ? new Date(parsed.year, parsed.month - 1, parsed.day)
    : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={name} className="text-xs font-medium text-fg-muted">
          {label}
        </label>
      )}
      <div className="relative">
        <DatePicker
          id={name}
          name={name}
          portal
          value={pickerValue}
          onChange={(date: Value) => {
            const civil = toGregorianCivil(date);
            const formatted = civil ? formatJalaliInput(civil) : undefined;
            setDraft(formatted ?? "");
            onChange(formatted);
          }}
          calendar={persian}
          locale={persian_fa}
          format="YYYY/MM/DD"
          calendarPosition="bottom-left"
          disabled={disabled}
          containerClassName="w-full"
          className="blue not-close-modal"
          style={{ width: "100%" }}
          weekDays={["ش", "ی", "د", "س", "چ", "پ", "ج"]}
          months={[
            "فروردین",
            "اردیبهشت",
            "خرداد",
            "تیر",
            "مرداد",
            "شهریور",
            "مهر",
            "آبان",
            "آذر",
            "دی",
            "بهمن",
            "اسفند",
          ]}
          portalTarget={typeof document !== "undefined" ? document.body : undefined}
          zIndex={100000}
          render={(_formatted, openCalendar) => (
            <div dir="ltr" className="relative">
              <input
                ref={inputRef}
                id={name}
                name={name}
                type="text"
                inputMode="numeric"
                dir="ltr"
                autoComplete="off"
                value={draft}
                disabled={disabled}
                placeholder={placeholder}
                onClick={() => {
                  if (!disabled) openCalendar();
                }}
                onChange={(event) => {
                  const next = event.target.value;
                  setDraft(next);
                  onChange(next || undefined);
                }}
                className={`w-full rounded-xl border border-line bg-surface-sunken py-2 pl-3 pr-9 text-left text-sm text-fg placeholder:text-fg-faint transition-colors duration-200 hover:border-line-strong focus:border-line-focus focus:outline-none ${
                  disabled ? "cursor-not-allowed opacity-60" : ""
                }`}
              />
              {draft && !disabled && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setDraft("");
                    onChange(undefined);
                  }}
                  aria-label="پاک کردن تاریخ"
                  title="پاک کردن تاریخ"
                  className="absolute right-2 top-1/2 z-10 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              )}
            </div>
          )}
        />
      </div>
    </div>
  );
}

export default PatrolDateField;
