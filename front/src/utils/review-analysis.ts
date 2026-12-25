import type {
  OversightAnalysisKey,
  OversightAnalysisModel,
  OversightAnalysisPeriodUnit,
  OversightAnalysisRequest,
} from "@/services/report-sources";
import {
  formatJalaliInput,
  parseJalaliInput,
  toRequestDate,
} from "@/utils/review-queue";

export type AnalysisAxis = "overview" | "temporal";

export type AnalysisFilterValues = {
  dateFrom?: string;
  dateTo?: string;
  sendFrom?: string;
  sendTo?: string;
  number?: string;
  type?: "damage" | "crash";
  status?: "approved" | "completed";
  severity?: string;
  collision?: string;
  officerId?: string;
  travelDirection?: "WEST" | "EAST";
  lighting?: string;
  weather?: string;
  vehicle?: string;
  cargo?: string;
};

export type AnalysisPageState = {
  axis: AnalysisAxis;
  key: OversightAnalysisKey;
  filters: AnalysisFilterValues;
  period: OversightAnalysisPeriodUnit;
  impact: string;
  holidays: string[];
  holidayText: string;
  hidden: boolean;
};

export type AnalysisChoiceKey =
  | "type"
  | "status"
  | "severity"
  | "collision"
  | "officerId"
  | "travelDirection"
  | "lighting"
  | "weather"
  | "vehicle"
  | "cargo";

export type AnalysisChoice = {
  key: AnalysisChoiceKey;
  label: string;
  options: Array<{ value: string; label: string }>;
};

export const ANALYSIS_AXIS_LABELS: Record<AnalysisAxis, string> = {
  overview: "دید کلی",
  temporal: "مقایسه زمانی",
};

export const ANALYSIS_KEYS: OversightAnalysisKey[] = [
  "holiday",
  "hour",
  "collision",
  "severity",
  "count",
  "fatal",
  "night",
  "impact",
];

export const ANALYSIS_TABS: Record<
  AnalysisAxis,
  Array<{ key: OversightAnalysisKey; label: string }>
> = {
  overview: [
    { key: "holiday", label: "تحلیل ماهانه تعطیلات" },
    { key: "hour", label: "تحلیل ساعتی روز و هفته" },
    { key: "collision", label: "تحلیل انواع برخورد" },
    { key: "severity", label: "سهم شدت تصادف" },
  ],
  temporal: [
    { key: "count", label: "شمار تصادفات" },
    { key: "fatal", label: "سهم تصادفات فوتی از شدید" },
    { key: "night", label: "تصادف در شب" },
    { key: "impact", label: "نحوه و نوع برخورد" },
  ],
};

export const ANALYSIS_CHART_LABELS: Record<OversightAnalysisKey, string> = {
  holiday: "تحلیل ماهانه تعطیلات",
  hour: "تحلیل ساعتی روز و هفته",
  collision: "تحلیل انواع برخورد",
  severity: "سهم شدت تصادف",
  count: "شمار تصادفات",
  fatal: "سهم تصادفات فوتی از شدید",
  night: "تصادف در شب",
  impact: "نحوه و نوع برخورد",
};

export const ANALYSIS_DESCRIPTIONS: Record<OversightAnalysisKey, string> = {
  holiday:
    "مقایسه تعداد تصادفات ثبت‌شده در روزهای تعطیل و غیرتعطیل به تفکیک ماه شمسی",
  hour: "توزیع تصادفات بر اساس ساعت وقوع و روز هفته به وقت ایران",
  collision: "فراوانی انواع برخورد بر اساس فهرست مصوب فرم تصادف",
  severity: "تعداد و سهم تصادفات به تفکیک شدت ثبت‌شده",
  count: "مقایسه تعداد تصادفات تأییدشده در دوره‌های زمانی",
  fatal: "نسبت تصادفات فوتی در صحنه به مجموع تصادفات جرحی و فوتی در صحنه",
  night: "مقایسه تعداد و سهم تصادفات در شب با روشنایی و بدون روشنایی",
  impact: "مقایسه زمانی انواع برخورد بر اساس همان فیلد مصوب نوع برخورد",
};

export const ANALYSIS_MONTHS = [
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
];

export const ANALYSIS_DAYS = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
];

export const ANALYSIS_SEVERITY = ["خسارتی", "جرحی", "فوتی در صحنه"];

export const ANALYSIS_LIGHT = [
  "روز",
  "طلوع",
  "غروب",
  "شب با روشنایی",
  "شب بدون روشنایی",
];

export const ANALYSIS_WEATHER = [
  "صاف",
  "ابری",
  "بارانی",
  "برفی",
  "مه‌آلود",
  "غبارآلود",
  "باد شدید",
  "طوفان شن",
];

export const ANALYSIS_VEHICLE_TYPES = [
  "سواری",
  "وانت بار",
  "موتورسیکلت",
  "مینی‌بوس",
  "اتوبوس",
  "کامیونت",
  "کامیون",
  "تریلی",
  "تانکر حمل مواد خطرناک",
  "خودروی آتش‌نشانی",
  "سایر",
];

export const ANALYSIS_CARGO_TYPES = [
  "بدون بار",
  "مواد سوختی",
  "محصولات کشاورزی",
  "مصالح ساختمانی",
  "مواد خطرناک",
  "سایر",
];

export const ANALYSIS_COLLISIONS = [
  "برخورد وسیله نقلیه با یک وسیله نقلیه",
  "واژگونی و سقوط",
  "خروج از جاده",
  "برخورد وسیله نقلیه با شیء ثابت",
  "ایجاد حریق",
  "برخورد وسیله نقلیه با حیوان",
  "چندبرخوردی",
  "برخورد وسیله نقلیه با چند وسیله نقلیه",
  "برخورد با وسیله پارک‌شده",
  "برخورد وسیله نقلیه با موتورسیکلت",
  "برخورد وسیله نقلیه با عابر",
  "برخورد موتورسیکلت با دوچرخه",
  "پرتاب سرنشین",
  "برخورد موتورسیکلت با موتورسیکلت",
  "برخورد وسیله نقلیه با دوچرخه",
  "برخورد دوچرخه با عابر",
  "برخورد موتورسیکلت با عابر",
  "سقوط عابر",
  "برخورد با سوارکار / سوارکاران",
  "نامشخص",
];

const optionList = (values: string[]) =>
  values.map((value) => ({ value, label: value }));

export const ANALYSIS_CHOICES: AnalysisChoice[] = [
  {
    key: "type",
    label: "نوع گزارش",
    options: [
      { value: "damage", label: "تصادف با آسیب به تجهیزات راه" },
      { value: "crash", label: "تصادف بدون آسیب به تجهیزات راه" },
    ],
  },
  {
    key: "status",
    label: "وضعیت بررسی",
    options: [
      { value: "approved", label: "تأییدشده در انتظار تکمیل" },
      { value: "completed", label: "تکمیل‌شده" },
    ],
  },
  {
    key: "severity",
    label: "شدت تصادف",
    options: optionList(ANALYSIS_SEVERITY),
  },
  {
    key: "collision",
    label: "نوع برخورد",
    options: optionList(ANALYSIS_COLLISIONS),
  },
  {
    key: "officerId",
    label: "مأمور گشت",
    options: [],
  },
  {
    key: "travelDirection",
    label: "جهت حرکت",
    options: [
      { value: "WEST", label: "اهواز به بندر امام" },
      { value: "EAST", label: "بندر امام به اهواز" },
    ],
  },
  {
    key: "lighting",
    label: "وضعیت روشنایی",
    options: optionList(ANALYSIS_LIGHT),
  },
  {
    key: "weather",
    label: "وضعیت آب‌وهوا",
    options: optionList(ANALYSIS_WEATHER),
  },
  {
    key: "vehicle",
    label: "نوع وسیله نقلیه",
    options: optionList(ANALYSIS_VEHICLE_TYPES),
  },
  {
    key: "cargo",
    label: "نوع بار",
    options: optionList(ANALYSIS_CARGO_TYPES),
  },
];

export const ANALYSIS_DEFAULTS: AnalysisPageState = {
  axis: "overview",
  key: "holiday",
  filters: {},
  period: "month",
  impact: "all",
  holidays: [],
  holidayText: "",
  hidden: false,
};

export const ANALYSIS_DATE_ERROR =
  "تاریخ نامعتبر است؛ تاریخ شمسی را با قالب سال/ماه/روز وارد کنید.";
export const ANALYSIS_RANGE_ERROR =
  "تاریخ شروع نباید پس از تاریخ پایان باشد.";
export const ANALYSIS_HOLIDAY_ERROR =
  "حداقل یک تاریخ در فهرست تعطیلات نامعتبر است.";
export const ANALYSIS_REFRESH_MESSAGE =
  "تحلیل بر اساس آخرین گزارش‌های موجود به‌روزرسانی شد.";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export const toPersianDigits = (value: string | number): string =>
  String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]);

const isoTemporalKeys: OversightAnalysisKey[] = [
  "count",
  "fatal",
  "night",
  "impact",
];

export function parseAnalysisHolidays(
  text?: string,
): { dates: string[]; error: string | null } {
  if (!text || !text.trim()) return { dates: [], error: null };
  const parts = text.split(/[\n,،؛]+/).map((part) => part.trim()).filter(Boolean);
  const dates: string[] = [];
  for (const part of parts) {
    const iso = toRequestDate(part);
    if (!iso) return { dates: [], error: ANALYSIS_HOLIDAY_ERROR };
    if (!dates.includes(iso)) dates.push(iso);
  }
  return { dates, error: null };
}

export function analysisHolidayText(dates: string[]): string {
  return dates
    .map((iso) => {
      const [year, month, day] = iso.split("-").map(Number);
      return formatJalaliInput({ year, month, day });
    })
    .join("\n");
}

const DATE_KEYS = ["dateFrom", "dateTo", "sendFrom", "sendTo"] as const;

export function normalizeAnalysisFilters(
  filters: AnalysisFilterValues,
): AnalysisFilterValues {
  const next: AnalysisFilterValues = {};
  const number = filters.number?.trim();
  if (number) next.number = number;
  for (const key of DATE_KEYS) {
    const value = filters[key]?.trim();
    if (!value) continue;
    const parsed = parseJalaliInput(value);
    next[key] = parsed ? formatJalaliInput(parsed) : value;
  }
  const stringKeys = [
    "severity",
    "collision",
    "officerId",
    "lighting",
    "weather",
    "vehicle",
    "cargo",
  ] as const;
  for (const key of stringKeys) {
    const value = filters[key]?.trim();
    if (value) next[key] = value;
  }
  if (filters.type === "damage" || filters.type === "crash") {
    next.type = filters.type;
  }
  if (filters.status === "approved" || filters.status === "completed") {
    next.status = filters.status;
  }
  if (filters.travelDirection === "WEST" || filters.travelDirection === "EAST") {
    next.travelDirection = filters.travelDirection;
  }
  return next;
}

export function validateAnalysisFilters(
  filters: AnalysisFilterValues,
  holidayText?: string,
): string | null {
  for (const key of DATE_KEYS) {
    const value = filters[key]?.trim();
    if (value && !parseJalaliInput(value)) return ANALYSIS_DATE_ERROR;
  }
  const occurrenceFrom = toRequestDate(filters.dateFrom);
  const occurrenceTo = toRequestDate(filters.dateTo);
  if (occurrenceFrom && occurrenceTo && occurrenceFrom > occurrenceTo) {
    return ANALYSIS_RANGE_ERROR;
  }
  const sendFrom = toRequestDate(filters.sendFrom);
  const sendTo = toRequestDate(filters.sendTo);
  if (sendFrom && sendTo && sendFrom > sendTo) return ANALYSIS_RANGE_ERROR;
  if (holidayText !== undefined) {
    const holidays = parseAnalysisHolidays(holidayText);
    if (holidays.error) return holidays.error;
  }
  return null;
}

export function toAnalysisRequest(
  state: Pick<AnalysisPageState, "key" | "filters" | "period" | "impact" | "holidays">,
  organizationId?: string,
): OversightAnalysisRequest {
  const filters = state.filters;
  const request: OversightAnalysisRequest = {
    analysis: state.key,
    period: state.period,
    impact: state.impact,
  };
  if (organizationId) request.organizationId = organizationId;

  const dateFrom = toRequestDate(filters.dateFrom);
  if (dateFrom) request.dateFrom = dateFrom;
  const dateTo = toRequestDate(filters.dateTo);
  if (dateTo) request.dateTo = dateTo;
  const sendFrom = toRequestDate(filters.sendFrom);
  if (sendFrom) request.sendFrom = sendFrom;
  const sendTo = toRequestDate(filters.sendTo);
  if (sendTo) request.sendTo = sendTo;

  const number = filters.number?.trim();
  if (number) request.number = number;
  if (filters.type) request.type = filters.type;
  if (filters.status) request.status = filters.status;
  if (filters.severity) request.severity = filters.severity;
  if (filters.collision) request.collision = filters.collision;
  if (filters.lighting) request.lighting = filters.lighting;
  if (filters.weather) request.weather = filters.weather;
  if (filters.vehicle) request.vehicle = filters.vehicle;
  if (filters.cargo) request.cargo = filters.cargo;
  if (filters.officerId) request.officerIds = [filters.officerId];
  if (filters.travelDirection) {
    request.travelDirection = filters.travelDirection;
  }
  if (state.holidays.length > 0) request.holidays = state.holidays.slice();
  return request;
}

const displayJalali = (value?: string): string | undefined => {
  if (!value) return undefined;
  const parsed = parseJalaliInput(value);
  return toPersianDigits(parsed ? formatJalaliInput(parsed) : value);
};

export function analysisFilterChips(
  filters: AnalysisFilterValues,
  officerNames?: Record<string, string>,
): string[] {
  const chips: string[] = [];
  if (filters.dateFrom || filters.dateTo) {
    chips.push(
      `وقوع: ${displayJalali(filters.dateFrom) ?? "ابتدا"} تا ${
        displayJalali(filters.dateTo) ?? "انتها"
      }`,
    );
  }
  if (filters.sendFrom || filters.sendTo) {
    chips.push(
      `ارسال: ${displayJalali(filters.sendFrom) ?? "ابتدا"} تا ${
        displayJalali(filters.sendTo) ?? "انتها"
      }`,
    );
  }
  if (filters.number) {
    chips.push(`شماره گزارش: ${toPersianDigits(filters.number)}`);
  }
  for (const choice of ANALYSIS_CHOICES) {
    const value = filters[choice.key];
    if (!value) continue;
    const option = choice.options.find((entry) => entry.value === value);
    const label = choice.key === "officerId"
      ? officerNames?.[value] ?? value
      : option?.label ?? value;
    chips.push(`${choice.label}: ${label}`);
  }
  return chips;
}

export function buildAnalysisCsv(
  model: Pick<OversightAnalysisModel, "table">,
): string {
  const rows = [model.table.headers, ...model.table.rows];
  const body = rows
    .map((row) =>
      row
        .map((cell) => {
          let text = String(cell ?? "");
          if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
          return `"${text.replace(/"/g, '""')}"`;
        })
        .join(",")
    )
    .join("\r\n");
  return `\uFEFF${body}`;
}

export function analysisCsvFilename(key: OversightAnalysisKey): string {
  return `Nejat_Analysis_${key}.csv`;
}

export function axisForChart(key: OversightAnalysisKey): AnalysisAxis {
  return isoTemporalKeys.includes(key) ? "temporal" : "overview";
}

export function chartsForAxis(
  axis: AnalysisAxis,
): Array<{ key: OversightAnalysisKey; label: string }> {
  return ANALYSIS_TABS[axis];
}

export function emptyAnalysisModel(
  key: OversightAnalysisKey,
): OversightAnalysisModel {
  return {
    analysis: key,
    total: 0,
    empty: true,
    kpis: [],
    table: { headers: [], rows: [] },
    chart: { kind: "bar", categories: [], series: [] },
    periods: 0,
  };
}

let currentState: AnalysisPageState | null = null;

export const analysisMemory = {
  get state(): AnalysisPageState | null {
    return currentState;
  },
  save(state: AnalysisPageState) {
    currentState = state;
  },
};
