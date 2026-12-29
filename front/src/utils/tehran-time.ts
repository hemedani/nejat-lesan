/**
 * Tehran wall-clock helpers.
 *
 * The backend stores instants as UTC ISO strings, and the people reading the
 * console are in Iran. Formatting with the browser's local timezone silently
 * shifts every date/time for a reviewer abroad (or on a machine set to UTC), and
 * building a date with `new Date("YYYY-MM-DD")` lands on UTC midnight — 03:30
 * Tehran, on the wrong calendar day. These helpers pin display and input to
 * Asia/Tehran so the stored instant and the shown Shamsi date agree everywhere.
 */

export const TEHRAN_TIME_ZONE = "Asia/Tehran";

export type WallClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TEHRAN_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const toDate = (value: Date | string | number): Date | null => {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** The Tehran calendar/clock fields of an instant. */
export function tehranWallClock(
  value: Date | string | number,
): WallClock | null {
  const date = toDate(value);
  if (!date) return null;
  const parts = partsFormatter.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value ?? NaN);
  const wall = {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
  };
  return Object.values(wall).every(Number.isFinite) ? wall : null;
}

/** Tehran's UTC offset in milliseconds at a given instant (handles DST eras). */
export function tehranOffsetMs(instant: Date): number {
  const wall = tehranWallClock(instant);
  if (!wall) return 0;
  const asUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
  );
  const floored = Math.floor(instant.getTime() / 1000) * 1000;
  return asUtc - floored;
}

/** A Tehran wall-clock date/time → the UTC instant it names. */
export function tehranWallClockToInstant(parts: {
  year: number;
  month: number;
  day: number;
  hour?: number;
  minute?: number;
  second?: number;
}): Date {
  const guess = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
  );
  const first = guess - tehranOffsetMs(new Date(guess));
  // One refinement covers the hour across a DST boundary.
  const refined = guess - tehranOffsetMs(new Date(first));
  return new Date(refined);
}

/** A Tehran wall-clock date/time → UTC ISO string. */
export function tehranWallClockToIso(parts: {
  year: number;
  month: number;
  day: number;
  hour?: number;
  minute?: number;
  second?: number;
}): string {
  return tehranWallClockToInstant(parts).toISOString();
}

/**
 * Whether a stored `date_of_accident` value looks like a bare calendar date
 * (no time of day) — `YYYY-MM-DD`, or a UTC-midnight instant left behind by an
 * earlier app build that sent the date-only string.
 */
export function isDateOnlyInstant(value?: string): boolean {
  if (!value) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return true;
  const date = toDate(value);
  if (!date) return false;
  return (
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0
  );
}
