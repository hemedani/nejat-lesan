"use client";

import DatePicker from "react-multi-date-picker";
import type { Value } from "react-multi-date-picker";
import TimePicker from "react-multi-date-picker/plugins/time_picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import { tehranWallClock, tehranWallClockToIso } from "@/utils/tehran-time";

type PatrolDateTimeFieldProps = {
  name: string;
  label: string;
  /** Stored UTC ISO instant (e.g. `2026-12-22T21:00:00.000Z`). */
  value?: string;
  onChange: (value?: string) => void;
  placeholder?: string;
  disabled?: boolean;
};

/** The Tehran calendar/clock of a stored instant, as a local Date for the picker. */
function toPickerDate(value?: string): Date | undefined {
  if (!value) return undefined;
  const wall = tehranWallClock(value);
  if (!wall) return undefined;
  return new Date(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute);
}

/** A picked Jalali date/time (Tehran wall clock) → the UTC instant it names. */
function fromPickedDate(value: Value): string | undefined {
  if (value == null || Array.isArray(value)) return undefined;
  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "string" || typeof value === "number") {
    date = new Date(value);
  } else {
    const converted = (value as { toDate?: () => Date }).toDate?.();
    if (!(converted instanceof Date)) return undefined;
    date = converted;
  }
  if (Number.isNaN(date.getTime())) return undefined;
  return tehranWallClockToIso({
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
  });
}

/**
 * Shamsi date + time picker (react-multi-date-picker, Persian calendar).
 *
 * The project's `PatrolDateField` picks a date only and `MyDateInput` is
 * react-hook-form-bound; report editors need a plain controlled date *and* time
 * field whose value is the stored UTC instant. Display and input are pinned to
 * Asia/Tehran so the shown Shamsi date/time matches the stored instant.
 */
export function PatrolDateTimeField({
  name,
  label,
  value,
  onChange,
  placeholder = "۱۴۰۵/۰۸/۲۸ ۱۴:۳۰",
  disabled = false,
}: PatrolDateTimeFieldProps) {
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
          value={toPickerDate(value)}
          onChange={(date: Value) => onChange(fromPickedDate(date))}
          calendar={persian}
          locale={persian_fa}
          format="YYYY/MM/DD HH:mm"
          plugins={[<TimePicker hideSeconds key="time" position="bottom" />]}
          calendarPosition="bottom-left"
          disabled={disabled}
          editable={false}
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
          inputClass={`w-full rounded-xl border border-line bg-surface-sunken py-2.5 pl-3 pr-4 text-sm text-fg placeholder:text-fg-faint transition-colors duration-200 focus:border-line-focus focus:outline-none ${
            disabled
              ? "cursor-not-allowed opacity-60"
              : "hover:border-line-strong"
          }`}
          placeholder={placeholder}
        />
      </div>
    </div>
  );
}

export default PatrolDateTimeField;
