"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  LETTER_MAX_YEAR,
  LETTER_MIN_YEAR,
  LETTER_PERSIAN_MONTHS,
  LETTER_PERSIAN_WEEKDAYS,
  letterDateParts,
  letterDateString,
  letterMonthLength,
  letterMonthStartWeekday,
  letterShiftMonth,
  letterToday,
  toPersianDigits,
  validLetterDate,
} from "@/utils/review-letter";

const YEARS = Array.from(
  { length: LETTER_MAX_YEAR - LETTER_MIN_YEAR + 1 },
  (_, index) => LETTER_MIN_YEAR + index,
);

type CalendarView = { year: number; month: number };

/**
 * Jalali date picker for the letter's issue date.
 *
 * The month grid is algorithmic (no holiday feed, per the spec): real month
 * lengths from the shared Jalali helpers, Saturday-first week, year range
 * 1200–1600. The trigger keeps the same contract as a text field so the
 * editor's validation and "jump to first invalid control" behaviour still find
 * it through `data-letter-field` and `aria-invalid`.
 */
export function LetterCalendar({
  id,
  value,
  invalid = false,
  describedBy,
  onPick,
}: {
  id: string;
  value: string;
  invalid?: boolean;
  describedBy?: string;
  onPick: (date: string) => void;
}) {
  const today = useMemo(() => letterToday(), []);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<CalendarView>(() => {
    const parts = letterDateParts(value) ?? letterDateParts(today);
    return { year: parts?.year ?? LETTER_MIN_YEAR, month: parts?.month ?? 1 };
  });
  const fieldRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  const selected = validLetterDate(value);

  const close = useCallback((focusTrigger = false) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  }, []);

  const openPicker = () => {
    const parts = letterDateParts(selected || today);
    if (parts) setView({ year: parts.year, month: parts.month });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const popup = popupRef.current;
    const target = popup?.querySelector<HTMLElement>('[aria-pressed="true"]') ??
      popup?.querySelector<HTMLElement>("[data-letter-month]");
    target?.focus({ preventScroll: true });
    popup?.scrollIntoView({ block: "nearest" });

    const handlePointerDown = (event: PointerEvent) => {
      if (fieldRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open, close]);

  const prev = letterShiftMonth(view.year, view.month, -1);
  const next = letterShiftMonth(view.year, view.month, 1);
  const firstWeekday = letterMonthStartWeekday(view.year, view.month);
  const days = Array.from(
    { length: letterMonthLength(view.year, view.month) },
    (_, index) => index + 1,
  );

  const pick = (date: string) => {
    const normalized = validLetterDate(date);
    if (!normalized) return;
    onPick(normalized);
    close(true);
  };

  const stepMonth = (step: number) => {
    const moved = letterShiftMonth(view.year, view.month, step);
    if (!moved) return;
    setView(moved);
    requestAnimationFrame(() => {
      const popup = popupRef.current;
      const button = popup?.querySelector<HTMLButtonElement>(
        `[data-letter-step="${step}"]`,
      );
      if (button && !button.disabled) {
        button.focus({ preventScroll: true });
      } else {
        popup?.querySelector<HTMLElement>("[data-letter-month]")?.focus({
          preventScroll: true,
        });
      }
    });
  };

  return (
    <div className="insurance-date-field" ref={fieldRef}>
      <button
        type="button"
        id={id}
        ref={triggerRef}
        className="insurance-input insurance-date-trigger"
        data-letter-field="issueDate"
        data-invalid={invalid ? "true" : undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={`${id}-popup`}
        aria-describedby={describedBy}
        onClick={() => {
          if (open) close();
          else openPicker();
        }}
      >
        <bdi dir="ltr">{toPersianDigits(selected || value || "—")}</bdi>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div
          className="insurance-date-popup"
          id={`${id}-popup`}
          role="dialog"
          aria-label="تقویم شمسی"
          ref={popupRef}
        >
          <div className="insurance-date-nav">
            <button
              type="button"
              className="insurance-input"
              data-letter-step="-1"
              aria-label="ماه قبل"
              disabled={!prev}
              onClick={() => stepMonth(-1)}
            >
              ‹
            </button>
            <select
              className="insurance-input"
              data-letter-month
              aria-label="ماه"
              value={view.month}
              onChange={(event) =>
                setView((current) => ({
                  ...current,
                  month: Number(event.target.value),
                }))}
            >
              {LETTER_PERSIAN_MONTHS.map((label, index) => (
                <option key={label} value={index + 1}>
                  {label}
                </option>
              ))}
            </select>
            <select
              className="insurance-input"
              data-letter-year
              aria-label="سال"
              value={view.year}
              onChange={(event) =>
                setView((current) => ({
                  ...current,
                  year: Number(event.target.value),
                }))}
            >
              {YEARS.map((year) => (
                <option key={year} value={year}>
                  {toPersianDigits(year)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="insurance-input"
              data-letter-step="1"
              aria-label="ماه بعد"
              disabled={!next}
              onClick={() => stepMonth(1)}
            >
              ›
            </button>
          </div>
          <div className="insurance-date-grid">
            {LETTER_PERSIAN_WEEKDAYS.map((name) => (
              <span key={name} className="insurance-date-weekday">
                {name}
              </span>
            ))}
            {Array.from({ length: firstWeekday }, (_, index) => (
              <span key={`blank-${index}`} aria-hidden="true" />
            ))}
            {days.map((day) => {
              const date = letterDateString(view.year, view.month, day);
              const isSelected = selected === date;
              return (
                <button
                  key={date}
                  type="button"
                  className={isSelected ? "is-selected" : ""}
                  aria-pressed={isSelected}
                  aria-current={date === today ? "date" : undefined}
                  aria-label={`${toPersianDigits(day)} ${
                    LETTER_PERSIAN_MONTHS[view.month - 1]
                  } ${toPersianDigits(view.year)}`}
                  onClick={() => pick(date)}
                >
                  {toPersianDigits(day)}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="insurance-input insurance-date-today"
            onClick={() => pick(today)}
          >
            امروز
          </button>
        </div>
      )}
    </div>
  );
}
