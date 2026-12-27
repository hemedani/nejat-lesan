import type {
  OversightGeometry,
  OversightListFilters,
} from "@/services/report-sources";
import type { ReviewStatus } from "@/types/patrol";

export type ReviewCenterMode = "queue" | "archive" | "map";

export type ReviewDirection = "WEST" | "EAST";

export type ReviewDatePreset = "7" | "30" | "365";

export type ReviewCenterFilters = {
  status?: ReviewStatus;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  groupKeys?: string[];
  number?: string;
  accidentTypes?: string[];
  collisionTypes?: string[];
  officerIds?: string[];
  travelDirection?: ReviewDirection;
  sendFrom?: string;
  sendTo?: string;
  eventPreset?: ReviewDatePreset;
  sendPreset?: ReviewDatePreset;
  page: number;
};

export type CivilDate = { year: number; month: number; day: number };

export type ReviewDateField =
  | "occurrenceFrom"
  | "occurrenceTo"
  | "sendFrom"
  | "sendTo"
  | "occurrenceRange"
  | "sendRange";

export type ReviewDateWarning = {
  field: ReviewDateField;
  message: string;
};

export const REVIEW_QUEUE_STATUSES: ReviewStatus[] = [
  "submitted",
  "under_review",
  "returned",
  "rejected",
];

export const REVIEW_ARCHIVE_STATUSES: ReviewStatus[] = ["approved", "completed"];

export const REVIEW_CENTER_PAGE_SIZE = 10;

export const REVIEW_DATE_PRESET_OPTIONS: Array<{
  value?: ReviewDatePreset;
  label: string;
}> = [
  { label: "همه تاریخ‌ها" },
  { value: "7", label: "یک هفته اخیر" },
  { value: "30", label: "یک ماه اخیر" },
  { value: "365", label: "یک سال اخیر" },
];

const statusesForMode = (mode: ReviewCenterMode): ReviewStatus[] =>
  mode === "archive" || mode === "map"
    ? REVIEW_ARCHIVE_STATUSES
    : REVIEW_QUEUE_STATUSES;

const clean = (value: string | null | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const cleanGroupKeys = (values: string[] | undefined): string[] | undefined => {
  const cleaned = [
    ...new Set(
      (values ?? []).map((value) => value.trim()).filter(Boolean),
    ),
  ];
  return cleaned.length > 0 ? cleaned : undefined;
};

const cleanList = (values: string[] | undefined): string[] | undefined =>
  cleanGroupKeys(values);

const parseDirections = (value: string | null): ReviewDirection | undefined =>
  value === "WEST" || value === "EAST" ? value : undefined;

const parsePreset = (value: string | null): ReviewDatePreset | undefined =>
  value === "7" || value === "30" || value === "365" ? value : undefined;

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

const toLatinDigits = (value: string): string =>
  value.replace(/[۰-۹٠-٩]/g, (digit) => {
    const persian = PERSIAN_DIGITS.indexOf(digit);
    if (persian >= 0) return String(persian);
    return String(ARABIC_DIGITS.indexOf(digit));
  });

const pad2 = (value: number): string => String(value).padStart(2, "0");

const pad4 = (value: number): string => String(value).padStart(4, "0");

const div = (a: number, b: number): number => Math.trunc(a / b);

const mod = (a: number, b: number): number => a - Math.trunc(a / b) * b;

const JALALI_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
  2192, 2262, 2324, 2394, 2456, 3178,
];

const jalCal = (
  jy: number,
): { leap: number; gy: number; march: number } => {
  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  if (jy < jp || jy >= JALALI_BREAKS[bl - 1]) {
    throw new RangeError("Invalid Jalaali year");
  }
  let jump = 0;
  for (let i = 1; i < bl; i += 1) {
    const jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap, gy, march };
};

const g2d = (gy: number, gm: number, gd: number): number => {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
};

const d2g = (jdn: number): { gy: number; gm: number; gd: number } => {
  let j = 4 * jdn + 139361631;
  j =
    j +
    div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 -
    3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
};

const j2d = (jy: number, jm: number, jd: number): number => {
  const r = jalCal(jy);
  return (
    g2d(r.gy, 3, r.march) +
    (jm - 1) * 31 -
    div(jm, 7) * (jm - 7) +
    jd -
    1
  );
};

const d2j = (
  jdn: number,
): { jy: number; jm: number; jd: number } => {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  if (k >= 0) {
    if (k <= 185) {
      const jm = 1 + div(k, 31);
      const jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  const jm = 7 + div(k, 30);
  const jd = mod(k, 30) + 1;
  return { jy, jm, jd };
};

const isGregorianCivilDate = (date: CivilDate): boolean =>
  Number.isInteger(date.year) &&
  Number.isInteger(date.month) &&
  Number.isInteger(date.day) &&
  date.month >= 1 &&
  date.month <= 12 &&
  date.day >= 1 &&
  date.day <= 31;

const civilToIso = (date: CivilDate): string =>
  `${pad4(date.year)}-${pad2(date.month)}-${pad2(date.day)}`;

export const parseJalaliInput = (text?: string): CivilDate | null => {
  if (typeof text !== "string") return null;
  const normalized = toLatinDigits(text.trim());
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);
  if (!match) return null;
  const jy = Number(match[1]);
  const jm = Number(match[2]);
  const jd = Number(match[3]);
  if (jm < 1 || jm > 12 || jd < 1 || jd > 31) return null;
  try {
    const jdn = j2d(jy, jm, jd);
    const back = d2j(jdn);
    if (back.jy !== jy || back.jm !== jm || back.jd !== jd) return null;
    const g = d2g(jdn);
    const date = { year: g.gy, month: g.gm, day: g.gd };
    return isGregorianCivilDate(date) ? date : null;
  } catch {
    return null;
  }
};

export const formatJalaliInput = (date: CivilDate): string => {
  const jdn = g2d(date.year, date.month, date.day);
  const j = d2j(jdn);
  return `${pad4(j.jy)}/${pad2(j.jm)}/${pad2(j.jd)}`;
};

export const toRequestDate = (value?: string): string | undefined => {
  const parsed = parseJalaliInput(value);
  return parsed ? civilToIso(parsed) : undefined;
};

const normalizeJalaliText = (
  value: string | null | undefined,
): string | undefined => {
  const cleaned = clean(value);
  if (!cleaned) return undefined;
  const latin = toLatinDigits(cleaned);
  const parsed = parseJalaliInput(latin);
  return parsed ? formatJalaliInput(parsed) : latin;
};

const PRESET_DAYS: Record<ReviewDatePreset, number> = {
  "7": 7,
  "30": 30,
  "365": 365,
};

const localCivil = (date: Date): CivilDate => ({
  year: date.getFullYear(),
  month: date.getMonth() + 1,
  day: date.getDate(),
});

const shiftedLocalIso = (now: Date, days: number): string => {
  const shifted = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + days,
  );
  return civilToIso(localCivil(shifted));
};

export const effectiveDateBound = (
  manualFrom?: string,
  manualTo?: string,
  preset?: ReviewDatePreset,
  now: Date = new Date(),
): { dateFrom?: string; dateTo?: string } => {
  const manualFromIso = toRequestDate(manualFrom);
  const manualToIso = toRequestDate(manualTo);
  let presetFrom: string | undefined;
  if (preset && PRESET_DAYS[preset]) {
    presetFrom = shiftedLocalIso(now, -(PRESET_DAYS[preset] - 1));
  }
  let dateFrom = manualFromIso;
  if (presetFrom && (!dateFrom || presetFrom > dateFrom)) {
    dateFrom = presetFrom;
  }
  return {
    ...(dateFrom ? { dateFrom } : {}),
    ...(manualToIso ? { dateTo: manualToIso } : {}),
  };
};

const INVALID_DATE_MESSAGES: Record<
  "occurrenceFrom" | "occurrenceTo" | "sendFrom" | "sendTo",
  string
> = {
  occurrenceFrom: "زمان وقوع از نامعتبر است.",
  occurrenceTo: "زمان وقوع تا نامعتبر است.",
  sendFrom: "ارسال از نامعتبر است.",
  sendTo: "ارسال تا نامعتبر است.",
};

const RANGE_MESSAGE = "تاریخ «از» باید پیش از تاریخ «تا» باشد.";

const hasDateText = (value: string | undefined): boolean =>
  Boolean(clean(value));

const validDateText = (value: string | undefined): boolean =>
  !hasDateText(value) || parseJalaliInput(clean(value)) !== null;

export const validateReviewDateFilters = (
  filters: Pick<
    ReviewCenterFilters,
    "dateFrom" | "dateTo" | "sendFrom" | "sendTo"
  >,
): ReviewDateWarning[] => {
  const warnings: ReviewDateWarning[] = [];

  if (!validDateText(filters.dateFrom)) {
    warnings.push({
      field: "occurrenceFrom",
      message: INVALID_DATE_MESSAGES.occurrenceFrom,
    });
  }
  if (!validDateText(filters.dateTo)) {
    warnings.push({
      field: "occurrenceTo",
      message: INVALID_DATE_MESSAGES.occurrenceTo,
    });
  }
  const occurrenceFrom = toRequestDate(filters.dateFrom);
  const occurrenceTo = toRequestDate(filters.dateTo);
  if (occurrenceFrom && occurrenceTo && occurrenceFrom > occurrenceTo) {
    warnings.push({ field: "occurrenceRange", message: RANGE_MESSAGE });
  }
  if (!validDateText(filters.sendFrom)) {
    warnings.push({
      field: "sendFrom",
      message: INVALID_DATE_MESSAGES.sendFrom,
    });
  }
  if (!validDateText(filters.sendTo)) {
    warnings.push({
      field: "sendTo",
      message: INVALID_DATE_MESSAGES.sendTo,
    });
  }
  const sendFrom = toRequestDate(filters.sendFrom);
  const sendTo = toRequestDate(filters.sendTo);
  if (sendFrom && sendTo && sendFrom > sendTo) {
    warnings.push({ field: "sendRange", message: RANGE_MESSAGE });
  }

  return warnings;
};

export function parseReviewCenterSearch(
  raw: string | URLSearchParams,
  mode: ReviewCenterMode,
): ReviewCenterFilters {
  const params = typeof raw === "string" ? new URLSearchParams(raw) : raw;
  const allowed = statusesForMode(mode);
  const rawStatus = params.get("status") as ReviewStatus | null;
  const status =
    mode !== "map" && rawStatus && allowed.includes(rawStatus)
      ? rawStatus
      : undefined;
  const search = clean(params.get("search"));
  const dateFrom = normalizeJalaliText(params.get("dateFrom"));
  const dateTo = normalizeJalaliText(params.get("dateTo"));
  const groupKeys =
    mode === "map" ? undefined : cleanGroupKeys(params.get("type")?.split(","));
  const number = clean(params.get("number"));
  const accidentTypes = cleanList(params.get("severity")?.split(","));
  const collisionTypes = cleanList(params.get("collision")?.split(","));
  const officerIds = cleanList(params.get("officer")?.split(","));
  const travelDirection = parseDirections(params.get("direction"));
  const sendFrom = normalizeJalaliText(params.get("sendFrom"));
  const sendTo = normalizeJalaliText(params.get("sendTo"));
  const eventPreset = parsePreset(params.get("eventPreset"));
  const sendPreset = parsePreset(params.get("sendPreset"));
  const rawPage = params.get("page");
  const parsedPage = rawPage && /^\d+$/.test(rawPage) ? Number(rawPage) : NaN;
  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  return {
    page,
    ...(status ? { status } : {}),
    ...(search ? { search } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
    ...(groupKeys ? { groupKeys } : {}),
    ...(number ? { number } : {}),
    ...(accidentTypes ? { accidentTypes } : {}),
    ...(collisionTypes ? { collisionTypes } : {}),
    ...(officerIds ? { officerIds } : {}),
    ...(travelDirection ? { travelDirection } : {}),
    ...(sendFrom ? { sendFrom } : {}),
    ...(sendTo ? { sendTo } : {}),
    ...(eventPreset ? { eventPreset } : {}),
    ...(sendPreset ? { sendPreset } : {}),
  };
}

export function toReviewCenterQuery(
  filters: ReviewCenterFilters,
  mode?: ReviewCenterMode,
): string {
  const params = new URLSearchParams();
  if (mode !== "map") {
    if (filters.status) params.set("status", filters.status);
  }
  const search = clean(filters.search);
  if (search) params.set("search", search);
  if (mode !== "map") {
    const groupKeys = cleanGroupKeys(filters.groupKeys);
    if (groupKeys) params.set("type", groupKeys.join(","));
  }
  const dateFrom = normalizeJalaliText(filters.dateFrom);
  if (dateFrom) params.set("dateFrom", dateFrom);
  const dateTo = normalizeJalaliText(filters.dateTo);
  if (dateTo) params.set("dateTo", dateTo);
  const number = clean(filters.number);
  if (number) params.set("number", number);
  const accidentTypes = cleanList(filters.accidentTypes);
  if (accidentTypes) params.set("severity", accidentTypes.join(","));
  const collisionTypes = cleanList(filters.collisionTypes);
  if (collisionTypes) params.set("collision", collisionTypes.join(","));
  const officerIds = cleanList(filters.officerIds);
  if (officerIds) params.set("officer", officerIds.join(","));
  if (filters.travelDirection === "WEST" || filters.travelDirection === "EAST") {
    params.set("direction", filters.travelDirection);
  }
  const sendFrom = normalizeJalaliText(filters.sendFrom);
  if (sendFrom) params.set("sendFrom", sendFrom);
  const sendTo = normalizeJalaliText(filters.sendTo);
  if (sendTo) params.set("sendTo", sendTo);
  if (filters.eventPreset && PRESET_DAYS[filters.eventPreset]) {
    params.set("eventPreset", filters.eventPreset);
  }
  if (filters.sendPreset && PRESET_DAYS[filters.sendPreset]) {
    params.set("sendPreset", filters.sendPreset);
  }
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

export function toOversightFilters(
  filters: ReviewCenterFilters,
  mode: ReviewCenterMode,
  organizationId?: string,
  geometry?: OversightGeometry,
): OversightListFilters {
  const allowed = statusesForMode(mode);
  const reviewStatus =
    filters.status && allowed.includes(filters.status)
      ? [filters.status]
      : [...allowed];
  const search = clean(filters.search);
  const groupKeys =
    mode === "map" ? ["accident"] : cleanGroupKeys(filters.groupKeys);
  const number = clean(filters.number);
  const accidentTypes = cleanList(filters.accidentTypes);
  const collisionTypes = cleanList(filters.collisionTypes);
  const officerIds = cleanList(filters.officerIds);
  const travelDirection =
    filters.travelDirection === "WEST" || filters.travelDirection === "EAST"
      ? filters.travelDirection
      : undefined;
  const occurrence = effectiveDateBound(
    filters.dateFrom,
    filters.dateTo,
    filters.eventPreset,
  );
  const send = effectiveDateBound(
    filters.sendFrom,
    filters.sendTo,
    filters.sendPreset,
  );
  const page =
    Number.isInteger(filters.page) && filters.page > 0 ? filters.page : 1;

  return {
    page,
    limit: REVIEW_CENTER_PAGE_SIZE,
    sort: "queue",
    includeMap: true,
    ...(organizationId ? { organizationId } : {}),
    reviewStatus,
    scopeReviewStatus: [...allowed],
    ...(mode === "map"
      ? { groupKeys: ["accident"], scopeGroupKeys: ["accident"] }
      : groupKeys
        ? { groupKeys }
        : {}),
    ...(search ? { search } : {}),
    ...(number ? { number } : {}),
    ...(accidentTypes ? { accidentTypes } : {}),
    ...(collisionTypes ? { collisionTypes } : {}),
    ...(officerIds ? { officerIds } : {}),
    ...(travelDirection ? { travelDirection } : {}),
    ...(occurrence.dateFrom ? { dateFrom: occurrence.dateFrom } : {}),
    ...(occurrence.dateTo ? { dateTo: occurrence.dateTo } : {}),
    ...(send.dateFrom ? { sendFrom: send.dateFrom } : {}),
    ...(send.dateTo ? { sendTo: send.dateTo } : {}),
    ...(geometry ? { geometry } : {}),
  };
}
