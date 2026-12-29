import {
  equipmentComponentById,
  equipmentTypeById,
  equipmentUnitById,
} from "@forms";
import type {
  DynamicAnswerRow,
  FacilityDamageDto,
  ReportDetailDoc,
  ReportSource,
} from "@/types/report-detail";
import { optionLabelFor } from "@/services/process-labels";
import { formatJalaliInput, parseJalaliInput } from "@/utils/review-queue";

/**
 * Insurance letter rules, pure and shared.
 *
 * The letter is a browser-local document built from one or more saved report
 * documents: no backend act stores it. Everything that decides *what* the letter
 * says — eligibility, source extraction/merge, BigInt totals, the Jalali
 * calendar, the draft record, the HTML markup and the OOXML package — lives here
 * so the React components only render and call storage/print helpers, and so the
 * whole contract can be asserted without a browser.
 */

// ---------------------------------------------------------------- constants

export const LETTER_DRAFT_VERSION = 1;
export const LETTER_DRAFT_PREFIX = `nejat.insurance-letter.v${LETTER_DRAFT_VERSION}:`;
export const LETTER_DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const LETTER_HEADER_SRC = "/letters/letterhead.png";
export const LETTER_FOOTER_SRC = "/letters/footer.png";

export const LETTER_COLUMN_TITLES = [
  "ردیف",
  "شرح خسارت یا هزینه",
  "واحد",
  "مقدار",
  "مبلغ (ریال)",
] as const;

export const LETTER_ROW_FIELDS = {
  description: "شرح خسارت یا هزینه",
  unit: "واحد",
  quantity: "مقدار",
  amount: "مبلغ (ریال)",
} as const;

export type LetterRowKey = keyof typeof LETTER_ROW_FIELDS;

export const LETTER_AMOUNT_ERROR =
  "مبلغ باید عدد صحیح مثبت باشد. برای نمونه ۱۲۳٬۵۰۰.";
export const LETTER_QUANTITY_ERROR =
  "مقدار باید عدد اعشاری یا صحیحِ مثبت باشد.";
export const LETTER_QUANTITY_INPUT_ERROR =
  "فقط رقم و یک ممیز وارد کنید. مقدار باید مثبت باشد.";
export const LETTER_DATE_ERROR = "تاریخ معتبر شمسی انتخاب کنید.";
export const LETTER_PHONE_ERROR = "شماره تماس معتبر وارد کنید.";
export const LETTER_DESCRIPTION_ERROR = "شرح ردیف را وارد کنید.";
export const LETTER_UNIT_ERROR = "واحد را وارد کنید.";
export const LETTER_ROW_REVIEW_WARNING =
  "مقدار تغییر کرده است. مبلغ را بازبینی کنید.";
export const LETTER_FONT_MISSING_MESSAGE =
  "فونت B Nazanin در این مرورگر در دسترس نیست. پیش‌نمایش موقت با قلم جایگزین نمایش داده می‌شود. برای چاپ یا PDF، فونت B Nazanin را نصب و صفحه را دوباره باز کنید. فایل Word با تنظیم B Nazanin تولید می‌شود و در Word نیز باید فونت نصب باشد.";
export const LETTER_PRINT_FONT_BLOCKED =
  "برای چاپ یا PDF، فونت B Nazanin را نصب و صفحه را دوباره باز کنید.";

export const LETTER_NOTICES = {
  unsupported:
    "پیش‌نویس پیشین قابل بازیابی نبود. فرم با اطلاعات گزارش باز شده است.",
  unavailable:
    "دسترسی به پیش‌نویس‌های ذخیره‌شده در این مرورگر ممکن نشد.",
  conflict:
    "پیش‌نویس در پنجره دیگری تغییر کرده است. برای بازیابی آخرین ذخیره، نامه را دوباره از گزارش باز کنید.",
  saveFailed:
    "پیش‌نویس ذخیره نشد. دسترسی یا فضای ذخیره‌سازی مرورگر را بررسی کنید.",
  saved: "پیش‌نویس در این مرورگر ذخیره شد.",
  rowRemoved: "ردیف از پیش‌نویس نامه حذف شد.",
  outputIncomplete:
    "ابتدا اطلاعات ضروری نامه و ردیف‌های خسارت را تکمیل کنید.",
} as const;

export const LETTER_COMPANY =
  "شرکت احداث، نگهداری و بهره‌برداری از آزادراه اهواز – بندر امام (ره)";

export const LETTER_COMPANY_IDENTITY = {
  name: LETTER_COMPANY,
  nationalId: "10102356572",
  economicId: "411195566496",
} as const;

export type LetterBankId = "maskan" | "mehr";

export type LetterBankAccount = {
  name: string;
  branch: string;
  iban: string;
  holder: string;
};

export const LETTER_BANK_ACCOUNTS: Record<LetterBankId, LetterBankAccount> = {
  maskan: {
    name: "بانک مسکن",
    branch: "سعادت‌آباد تهران",
    iban: "IR540140040000420220285142",
    holder: LETTER_COMPANY_IDENTITY.name,
  },
  mehr: {
    name: "بانک مهر ایران",
    branch: "سعادت‌آباد تهران",
    iban: "IR800600000000300375243877",
    holder: LETTER_COMPANY_IDENTITY.name,
  },
};

export const LETTER_DEFAULT_BANK: LetterBankId = "maskan";

export const LETTER_PERSIAN_MONTHS = [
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
] as const;

export const LETTER_PERSIAN_WEEKDAYS = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
] as const;

export const LETTER_MIN_YEAR = 1200;
export const LETTER_MAX_YEAR = 1600;

// ------------------------------------------------------------ field schema

export type LetterFieldKey =
  | "insurer"
  | "branch"
  | "letterNumber"
  | "issueDate"
  | "basis"
  | "evidence"
  | "event"
  | "location"
  | "damageSummary"
  | "attachments"
  | "bank"
  | "representative"
  | "phone"
  | "signer"
  | "signerRole";

export type LetterFields = {
  insurer: string;
  branch: string;
  letterNumber: string;
  issueDate: string;
  basis: string;
  evidence: string;
  event: string;
  location: string;
  /** `null` means auto mode: derived from the from-report rows. */
  damageSummary: string | null;
  attachments: string;
  bank: string;
  representative: string;
  phone: string;
  signer: string;
  signerRole: string;
};

export type LetterFieldDef = {
  key: LetterFieldKey;
  label: string;
  empty?: string;
  rows?: number;
  dir?: "ltr";
  mode?: "tel";
  hint?: string;
  wide?: boolean;
};

export type LetterFieldGroup = {
  title: string;
  fields: LetterFieldDef[];
};

export const LETTER_FIELD_GROUPS: LetterFieldGroup[] = [
  {
    title: "مخاطب و ثبت نامه",
    fields: [
      {
        key: "insurer",
        label: "نام شرکت بیمه",
        empty: "نام شرکت بیمه را وارد کنید.",
      },
      { key: "branch", label: "شعبه بیمه" },
      {
        key: "letterNumber",
        label: "شماره نامه",
        dir: "ltr",
        empty: "شماره نامه را وارد کنید.",
      },
      {
        key: "issueDate",
        label: "تاریخ نامه",
        empty: "تاریخ نامه را انتخاب کنید.",
      },
    ],
  },
  {
    title: "واقعه و مستندات",
    fields: [
      {
        key: "basis",
        label: "مبنای مطالبه خسارت",
        rows: 2,
        empty: "مبنای مطالبه خسارت را وارد کنید.",
      },
      {
        key: "evidence",
        label: "مستندات و گزارش‌های واقعه",
        rows: 2,
        empty: "مستندات و گزارش‌های واقعه را مشخص کنید.",
      },
      {
        key: "event",
        label: "شرح واقعه",
        rows: 2,
        empty: "شرح واقعه را وارد کنید.",
      },
      {
        key: "location",
        label: "موقعیت وقوع واقعه",
        wide: true,
        empty: "موقعیت وقوع واقعه را وارد کنید.",
      },
      {
        key: "damageSummary",
        label: "تجهیزات و اجزای خسارت‌دیده",
        wide: true,
        empty: "تجهیزات و اجزای خسارت‌دیده را مشخص کنید.",
      },
      {
        key: "attachments",
        label: "فهرست پیوست‌ها",
        rows: 2,
        hint: "نام هر پیوست را در یک خط بنویسید.",
      },
    ],
  },
  {
    title: "اطلاعات شرکت و امضا",
    fields: [
      {
        key: "bank",
        label: "بانک مقصد",
        empty: "بانک مقصد را انتخاب کنید.",
      },
      {
        key: "representative",
        label: "نام نماینده",
        empty: "نام نماینده را وارد کنید.",
      },
      {
        key: "phone",
        label: "شماره تماس نماینده",
        dir: "ltr",
        mode: "tel",
        empty: "شماره تماس نماینده را وارد کنید.",
      },
      {
        key: "signer",
        label: "نام و نام خانوادگی امضاکننده",
        empty: "نام امضاکننده را وارد کنید.",
      },
      {
        key: "signerRole",
        label: "سمت امضاکننده",
        empty: "سمت امضاکننده را وارد کنید.",
      },
    ],
  },
];

export const LETTER_ALL_FIELDS: LetterFieldDef[] = LETTER_FIELD_GROUPS.flatMap(
  (group) => group.fields,
);

// ------------------------------------------------------------ text helpers

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export const toLatinDigits = (value: string): string =>
  String(value ?? "").replace(/[۰-۹٠-٩]/g, (digit) => {
    const persian = PERSIAN_DIGITS.indexOf(digit);
    if (persian >= 0) return String(persian);
    const arabic = ARABIC_DIGITS.indexOf(digit);
    return arabic >= 0 ? String(arabic) : digit;
  });

export const toPersianDigits = (value: string | number): string =>
  String(value ?? "").replace(/[0-9٠-٩]/g, (digit) => {
    const latin = digit >= "0" && digit <= "9"
      ? digit.charCodeAt(0) - 48
      : ARABIC_DIGITS.indexOf(digit);
    return PERSIAN_DIGITS[latin] ?? digit;
  });

export const hasLetterText = (value?: string | null): boolean =>
  Boolean(
    value?.replace(
      /[\s\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu,
      "",
    ),
  );

const distinct = (values: string[]): string[] => [
  ...new Set(values.map((value) => value.trim()).filter(Boolean)),
];

const escapeHtml = (value: unknown): string => {
  const text = value === undefined || value === null ? "" : String(value);
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

const isolate = (value: string): string => `\u2066${value}\u2069`;

// --------------------------------------------------------- number helpers

const POSITIVE_INTEGER = /^[1-9]\d*$/;
const COMPLETE_DECIMAL = /^(?:\d+(?:\.\d+)?|\.\d+)$/;
const moneyFormat = new Intl.NumberFormat("fa-IR");

export const positiveLetterAmount = (value: string): boolean =>
  POSITIVE_INTEGER.test(value);

export const normalizeLetterQuantity = (value: string): string =>
  toLatinDigits(String(value ?? "")).trim().replaceAll("٫", ".");

export const validLetterQuantity = (value: string): boolean =>
  COMPLETE_DECIMAL.test(value) && /[1-9]/.test(value);

export const canonicalLetterQuantity = (value: string): string => {
  const [rawInteger, rawFraction] = value.split(".");
  const integer = rawInteger.replace(/^0+(?=\d)/, "") || "0";
  const fraction = rawFraction?.replace(/0+$/, "");
  return fraction ? `${integer}.${fraction}` : integer;
};

export const showLetterQuantity = (value: string): string =>
  toPersianDigits(value).replace(".", "٫");

export const showLetterMoney = (value: string): string =>
  value ? moneyFormat.format(BigInt(value)) : "";

/**
 * Digits from an amount input. Accepts plain digits (any numeral system) or
 * properly grouped thousands (`۱۲۳٬۵۰۰` / `123,500`); anything else is rejected
 * so a half-typed separator cannot silently become a different number.
 */
export const letterCurrencyDigits = (value: string): string | null => {
  const input = toLatinDigits(String(value ?? "")).trim();
  if (/^\d*$/.test(input)) return input;
  return /^\d{1,3}([,٬])\d{3}(?:\1\d{3})*$/.test(input)
    ? input.replace(/[,٬]/g, "")
    : null;
};

export const countLetterDigits = (value: string): number =>
  toLatinDigits(value).replace(/\D/g, "").length;

// ----------------------------------------------------------- calendar

export const letterDateString = (
  year: number,
  month: number,
  day: number,
): string => [year, month, day].map((part) => String(part).padStart(2, "0"))
  .join("/");

export const letterMonthLength = (year: number, month: number): number => {
  if (month <= 6) return 31;
  if (month <= 11) return 30;
  return parseJalaliInput(`${year}/12/30`) ? 30 : 29;
};

export const validLetterDate = (value: string): string => {
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(
    toLatinDigits(String(value ?? "")).trim(),
  );
  if (!match) return "";
  const [year, month, day] = match.slice(1).map(Number);
  return year >= LETTER_MIN_YEAR && year <= LETTER_MAX_YEAR &&
      month >= 1 && month <= 12 &&
      day >= 1 && day <= letterMonthLength(year, month)
    ? letterDateString(year, month, day)
    : "";
};

/** Tehran civil (Gregorian) date parts of an instant. */
export const letterTehranCivil = (
  now: Date,
): { year: number; month: number; day: number } => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const read = (type: string): number =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: read("year"), month: read("month"), day: read("day") };
};

/** Today's Jalali date in Iran, `YYYY/MM/DD`. */
export const letterToday = (now: Date = new Date()): string =>
  formatJalaliInput(letterTehranCivil(now));

export const letterDateParts = (
  value: string,
): { year: number; month: number; day: number } | null => {
  const valid = validLetterDate(value);
  if (!valid) return null;
  const [year, month, day] = valid.split("/").map(Number);
  return { year, month, day };
};

/** Saturday = 0 … Friday = 6 for the first day of a Jalali month. */
export const letterMonthStartWeekday = (
  year: number,
  month: number,
): number => {
  const civil = parseJalaliInput(`${year}/${month}/1`);
  if (!civil) return 0;
  const weekday = new Date(
    Date.UTC(civil.year, civil.month - 1, civil.day),
  ).getUTCDay();
  return (weekday + 1) % 7;
};

export const letterShiftMonth = (
  year: number,
  month: number,
  step: number,
): { year: number; month: number } | null => {
  let nextYear = year;
  let nextMonth = month + step;
  if (nextMonth === 0) {
    nextYear -= 1;
    nextMonth = 12;
  } else if (nextMonth === 13) {
    nextYear += 1;
    nextMonth = 1;
  }
  if (nextYear < LETTER_MIN_YEAR || nextYear > LETTER_MAX_YEAR) return null;
  return { year: nextYear, month: nextMonth };
};

const tehranTime = (date: Date): string => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type: string): string =>
    parts.find((part) => part.type === type)?.value ?? "00";
  return `${read("hour")}:${read("minute")}`;
};

export const letterStamp = (value?: string): string => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const jalali = formatJalaliInput(letterTehranCivil(date));
  return `در تاریخ ${toPersianDigits(jalali)}، ساعت ${
    toPersianDigits(tehranTime(date))
  }`;
};

export const letterStorageTime = (savedAt: string): string => {
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return "";
  return toPersianDigits(tehranTime(date));
};

// ------------------------------------------------------- source extraction

export type LetterSourceItem = {
  sourceId: string;
  description: string;
  unit: string;
  quantity: string;
};

export type LetterSourceInfo = {
  reportNumber: string;
  type: string;
  cause: string;
  occurredAt: string;
  stamp: string;
  place: string;
  equipmentName: string;
  event: string;
  evidence: string;
  attachments: string;
  items: LetterSourceItem[];
};

export const emptyLetterSourceInfo = (): LetterSourceInfo => ({
  reportNumber: "",
  type: "",
  cause: "",
  occurredAt: "",
  stamp: "",
  place: "",
  equipmentName: "",
  event: "",
  evidence: "",
  attachments: "",
  items: [],
});

const INCIDENT_TYPE_LABELS: Record<string, string> = {
  accident: "تصادف",
  road_breakdown: "خرابی راه",
  road_obstacle: "مانع در راه",
  other: "سایر رخدادها",
};

const DAMAGE_INCIDENT_TYPES = new Set([
  "road_breakdown",
  "road_obstacle",
  "other",
]);

export const letterReportNumber = (report: ReportDetailDoc): string => {
  const reportId = report.report_id?.trim();
  if (reportId) return reportId;
  if (report.serial !== undefined && report.serial !== null) {
    return String(report.serial);
  }
  return report._id.slice(-6);
};

const letterSourceType = (
  report: ReportDetailDoc,
  source: ReportSource,
): string => {
  if (source === "incident_report") {
    return report.form_title?.trim() || "گزارش رخداد";
  }
  const typeName = report.type?.name?.trim();
  if (typeName) return typeName;
  return INCIDENT_TYPE_LABELS[report.incident_type ?? "accident"] ?? "تصادف";
};

const letterOccurredAt = (
  report: ReportDetailDoc,
  source: ReportSource,
): string =>
  report.occurred_at ??
    (source === "accident" ? report.date_of_accident : report.reported_at) ??
    "";

const letterAttachmentNames = (report: ReportDetailDoc): string[] =>
  distinct((report.attachments ?? []).map((file) => file.name ?? ""));

const letterSketchReference = (
  report: ReportDetailDoc,
  source: ReportSource,
): string => {
  if (source !== "accident" || report.police_present !== true) return "";
  const series = report.seri;
  const serial = report.serial;
  if (!series && !serial) return "";
  return [
    "کروکی پلیس",
    series ? `سری ${toPersianDigits(series)}` : "",
    serial ? `سریال ${toPersianDigits(serial)}` : "",
  ].filter(Boolean).join("، ");
};

const letterDamageDescription = (card: FacilityDamageDto): string => {
  const parts = [
    card.asset_group?.name?.trim() ?? "",
    card.damage_type?.trim() ?? "",
  ].filter(Boolean);
  if (parts.length) return parts.join(" — ");
  return card.asset_code?.trim() ?? "";
};

const formDamageText = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const OBJECT_ID_RE = /^[0-9a-f]{24}$/i;

/**
 * Persian label for a damage row's equipment type.
 *
 * Three shapes reach this helper: a catalog slug (`guardrail`) from the
 * built-in form, a reference name resolved from `equipment_damage` («تجهیزات
 * عوارضی») for legacy rows, or a raw reference id when the lookup failed. An
 * unresolved id is never printed — a letter must not carry an ObjectId.
 */
const equipmentTypeLabel = (value: string, resolvedName?: string): string => {
  const raw = value.trim();
  const resolved = resolvedName?.trim() ?? "";
  if (resolved) return resolved;
  if (!raw || OBJECT_ID_RE.test(raw)) return "";
  const literal = optionLabelFor("equipmentType", raw);
  if (literal) return literal;
  const type = equipmentTypeById(raw);
  if (type) return type.label;
  return raw;
};

/** Persian label for one damaged component row. */
const componentLabel = (
  component: unknown,
  customLabel: unknown,
): string => {
  const custom = formDamageText(customLabel);
  if (custom) return custom;
  const raw = formDamageText(component);
  if (!raw || OBJECT_ID_RE.test(raw)) return "";
  const found = equipmentComponentById(raw);
  if (found) {
    if (!found.component.requires_custom_label) return found.component.label;
    // A custom component stores its own title in `customLabel`; without it the
    // catalog id (`other.other`) would only be noise.
    return raw === found.component.component_id ? "" : raw;
  }
  return raw;
};

/** Unit for a damaged component: the officer's custom unit or the catalog unit. */
const componentUnit = (component: unknown, customUnit: unknown): string => {
  const custom = formDamageText(customUnit);
  if (custom) return custom;
  const found = equipmentComponentById(formDamageText(component));
  const unitId = found?.component.unit_id;
  if (!unitId) return "";
  return equipmentUnitById(unitId)?.label ?? "";
};

/** Positive quantity in canonical form, or empty when it cannot be read. */
const damageQuantity = (value: unknown): string => {
  const raw = typeof value === "number" ? String(value) : formDamageText(value);
  if (!raw) return "";
  const normalized = normalizeLetterQuantity(raw);
  return validLetterQuantity(normalized)
    ? canonicalLetterQuantity(normalized)
    : "";
};

const damageItemDescription = (
  equipment: string,
  component: string,
  fallback: string,
): string => {
  const parts = [equipment, component].filter(Boolean);
  const unique = parts.filter((part, index) => parts.indexOf(part) === index);
  if (unique.length) return unique.join(" — ");
  return fallback.trim();
};

/**
 * Damage rows recorded by dynamic forms before the typed `facility_damage_dtos`
 * projection existed.
 *
 * Two shapes live in `form_answers.damages`:
 *
 * - the built-in accident form's rows (`equipmentType`, `components[]` with
 *   `component`/`quantity`/`action`/`customLabel`/`customUnit`, `description`),
 *   where each component is one line of the letter with its own quantity;
 * - older rows keyed by `damage_type` (sometimes with the component in
 *   `damage_description` or `damage_vehicleId`), where unit and quantity stay
 *   empty so the reviewer fills them.
 */
const letterFormDamageItems = (report: ReportDetailDoc): LetterSourceItem[] => {
  const answers = report.form_answers;
  if (!answers || typeof answers !== "object") return [];
  const damages = (answers as Record<string, unknown>).damages;
  if (!Array.isArray(damages)) return [];
  const items: LetterSourceItem[] = [];
  damages.forEach((entry, index) => {
    if (!entry || typeof entry !== "object") return;
    const row = entry as Record<string, unknown>;
    const equipmentValue = formDamageText(row.equipmentType);
    const description = formDamageText(row.description);
    const components = Array.isArray(row.components) ? row.components : [];

    if (!equipmentValue && !description && components.length === 0) {
      const legacy = formDamageText(row.damage_type) ||
        formDamageText(row.damage_description) ||
        formDamageText(row.damage_vehicleId);
      if (!legacy) return;
      items.push({
        sourceId: `form-damage-${index}`,
        description: legacy,
        unit: "",
        quantity: "",
      });
      return;
    }

    const equipment = equipmentTypeLabel(equipmentValue);
    if (components.length === 0) {
      const text = damageItemDescription(equipment, "", description);
      if (!text) return;
      items.push({
        sourceId: `form-damage-${index}`,
        description: text,
        unit: "",
        quantity: "",
      });
      return;
    }
    components.forEach((raw, componentIndex) => {
      if (!raw || typeof raw !== "object") return;
      const component = raw as Record<string, unknown>;
      const label = componentLabel(
        component.component,
        component.customLabel,
      );
      const text = damageItemDescription(equipment, label, description);
      if (!text) return;
      items.push({
        sourceId: `form-damage-${index}-${componentIndex}`,
        description: text,
        unit: componentUnit(component.component, component.customUnit),
        quantity: damageQuantity(component.quantity),
      });
    });
  });
  return items;
};

/** Text of a legacy dynamic row: the resolved name first, then the literal value. */
const dynamicRowValue = (row: DynamicAnswerRow): string =>
  row.answer_name?.trim() || row.value?.trim() || "";

type DynamicDamageDraft = {
  equipment?: string;
  description?: string;
  components: Map<number, Record<string, string>>;
};

/**
 * Damage rows recorded in legacy `dynamic_answers`.
 *
 * A report filed before `form_answers` existed keeps its damage answers as flat
 * rows: `hasDamage`, `damages[i].equipmentType`, `damages[i].components[j].
 * component|quantity|action|customLabel|customUnit` and `damages[i].description`.
 * The equipment type may be a catalog slug or a reference id whose name the
 * report detail fetch resolved into `answer_name`.
 */
const letterDynamicDamageItems = (
  report: ReportDetailDoc,
): LetterSourceItem[] => {
  const rows = report.dynamic_answers;
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const damages = new Map<number, DynamicDamageDraft>();
  const draftAt = (index: number): DynamicDamageDraft => {
    const existing = damages.get(index);
    if (existing) return existing;
    const created: DynamicDamageDraft = { components: new Map() };
    damages.set(index, created);
    return created;
  };

  for (const row of rows) {
    const key = row.question_key ?? "";
    const componentMatch =
      /^damages\[(\d+)\]\.components\[(\d+)\]\.([A-Za-z0-9_]+)$/.exec(key);
    if (componentMatch) {
      const damage = draftAt(Number(componentMatch[1]));
      const componentIndex = Number(componentMatch[2]);
      const component = damage.components.get(componentIndex) ?? {};
      component[componentMatch[3]] = dynamicRowValue(row);
      damage.components.set(componentIndex, component);
      continue;
    }
    const fieldMatch = /^damages\[(\d+)\]\.([A-Za-z0-9_]+)$/.exec(key);
    if (!fieldMatch) continue;
    const damage = draftAt(Number(fieldMatch[1]));
    if (fieldMatch[2] === "equipmentType") {
      damage.equipment = dynamicRowValue(row);
    } else if (fieldMatch[2] === "description") {
      damage.description = dynamicRowValue(row);
    }
  }

  const items: LetterSourceItem[] = [];
  const ordered = [...damages.entries()].sort((a, b) => a[0] - b[0]);
  for (const [index, damage] of ordered) {
    const equipment = equipmentTypeLabel(damage.equipment ?? "");
    const components = [...damage.components.entries()].sort((a, b) =>
      a[0] - b[0]
    );
    if (components.length === 0) {
      const text = damageItemDescription(
        equipment,
        "",
        damage.description ?? "",
      );
      if (!text) continue;
      items.push({
        sourceId: `dynamic-damage-${index}`,
        description: text,
        unit: "",
        quantity: "",
      });
      continue;
    }
    for (const [componentIndex, component] of components) {
      const label = componentLabel(
        component.component,
        component.customLabel,
      );
      const text = damageItemDescription(
        equipment,
        label,
        damage.description ?? "",
      );
      if (!text) continue;
      items.push({
        sourceId: `dynamic-damage-${index}-${componentIndex}`,
        description: text,
        unit: componentUnit(component.component, component.customUnit),
        quantity: damageQuantity(component.quantity),
      });
    }
  }
  return items;
};

/**
 * Extractable damage items.
 *
 * An accident that carries the `facility_damage_dtos` array is read only from
 * that array: an empty/invalid array must not silently fall back to legacy
 * equipment refs (spec chapter 17). When the typed array is absent, form-answer
 * `damages` rows are the next source because the dynamic incident form stores
 * damage there, then legacy `dynamic_answers` damage rows for reports filed
 * before `form_answers` existed. Legacy accidents and incident reports fall back
 * to `equipment_damages` refs, which carry names but no unit/quantity — the
 * editor warns and lets the reviewer complete them.
 */
export const letterItems = (
  report: ReportDetailDoc,
  source: ReportSource,
): LetterSourceItem[] => {
  if (source === "accident" && Array.isArray(report.facility_damage_dtos)) {
    return report.facility_damage_dtos.flatMap((card, index) => {
      const description = letterDamageDescription(card);
      const quantity = typeof card.quantity === "number" &&
          Number.isFinite(card.quantity) && card.quantity > 0
        ? canonicalLetterQuantity(
          normalizeLetterQuantity(String(card.quantity)),
        )
        : "";
      if (!description || !validLetterQuantity(quantity)) return [];
      return [{
        sourceId: `damage-${index}`,
        description,
        unit: (card.unit ?? "").trim(),
        quantity,
      }];
    });
  }
  const formItems = letterFormDamageItems(report);
  if (formItems.length) return formItems;
  const dynamicItems = letterDynamicDamageItems(report);
  if (dynamicItems.length) return dynamicItems;
  const refs = Array.isArray(report.equipment_damages)
    ? report.equipment_damages
    : [];
  return refs.flatMap((ref, index) => {
    const name = ref?.name?.trim();
    if (!name) return [];
    return [{
      sourceId: `equipment-${ref._id ?? index}`,
      description: name,
      unit: "",
      quantity: "",
    }];
  });
};

const YES_VALUES = new Set(["yes", "بله", "true", "1"]);

/**
 * Did the officer answer «آیا به تجهیزات راه آسیب وارد شده است؟» with yes?
 *
 * Checked in both storage shapes: the form's `hasDamage` answer and the legacy
 * `dynamic_answers` row (or any `damages[i]…` row, which is only recorded when
 * damage was reported). The letter button follows this answer wherever it is
 * present, even when the damage rows are too thin to prefill a table line.
 */
const letterReportsDamage = (report: ReportDetailDoc): boolean => {
  const answers = report.form_answers;
  if (answers && typeof answers === "object") {
    const flag = (answers as Record<string, unknown>).hasDamage;
    if (flag === true) return true;
    if (typeof flag === "string" && YES_VALUES.has(flag.trim().toLowerCase())) {
      return true;
    }
    const damages = (answers as Record<string, unknown>).damages;
    if (Array.isArray(damages) && damages.length > 0) return true;
  }
  const rows = report.dynamic_answers ?? [];
  for (const row of rows) {
    const key = row.question_key ?? "";
    if (key === "hasDamage") {
      const value = (row.answer_name ?? row.value ?? "").trim().toLowerCase();
      if (YES_VALUES.has(value)) return true;
    }
    if (/^damages\[\d+\]/.test(key)) return true;
  }
  return false;
};

const letterHasLegacyDamage = (
  report: ReportDetailDoc,
  source: ReportSource,
): boolean => {
  if ((report.equipment_damages?.length ?? 0) > 0) return true;
  if (letterReportsDamage(report)) return true;
  if (source === "accident") {
    return DAMAGE_INCIDENT_TYPES.has(report.incident_type ?? "") ||
      report.incident_payload?.needs_repair === true;
  }
  return report.needs_repair === true;
};

/** Equipment-type names recorded on the report, from form or dynamic damage rows. */
const letterDamageEquipmentNames = (report: ReportDetailDoc): string[] => {
  const names: string[] = [];
  const answers = report.form_answers;
  if (answers && typeof answers === "object") {
    const damages = (answers as Record<string, unknown>).damages;
    if (Array.isArray(damages)) {
      for (const entry of damages) {
        if (!entry || typeof entry !== "object") continue;
        const label = equipmentTypeLabel(
          formDamageText((entry as Record<string, unknown>).equipmentType),
        );
        if (label) names.push(label);
      }
    }
  }
  for (const row of report.dynamic_answers ?? []) {
    if (!/^damages\[\d+\]\.equipmentType$/.test(row.question_key ?? "")) {
      continue;
    }
    const label = equipmentTypeLabel(dynamicRowValue(row));
    if (label) names.push(label);
  }
  return distinct(names);
};

/** Can this saved report open the insurance letter editor? */
export const letterCanOpen = (
  report: ReportDetailDoc | null | undefined,
  source: ReportSource,
): boolean => {
  if (!report) return false;
  if (report.review_status !== "approved" && report.review_status !== "completed") {
    return false;
  }
  if (source === "accident" && Array.isArray(report.facility_damage_dtos)) {
    return letterItems(report, source).length > 0;
  }
  return letterItems(report, source).length > 0 ||
    letterHasLegacyDamage(report, source);
};

export const letterSourceInfo = (
  report: ReportDetailDoc,
  source: ReportSource,
): LetterSourceInfo => {
  const files = letterAttachmentNames(report);
  const items = letterItems(report, source);
  const sketch = letterSketchReference(report, source);
  const occurredAt = letterOccurredAt(report, source);
  const stamp = letterStamp(occurredAt);
  const direction = report.travel_direction?.trim();
  const placeParts = [
    direction && direction !== "نامشخص" ? `باند ${direction}` : "",
    report.kilometer !== undefined && report.kilometer !== null
      ? `کیلومتر ${toPersianDigits(report.kilometer)}`
      : "",
    report.meter !== undefined && report.meter !== null && report.meter > 0
      ? `متر ${toPersianDigits(report.meter)}`
      : "",
    report.road?.name?.trim() ?? "",
  ].filter(Boolean);
  const rawDescription = source === "accident"
    ? report.incident_payload?.description
    : report.description;
  const description = rawDescription?.trim().replace(/[.،؛]+$/u, "") ?? "";
  const equipmentNames = distinct(
    source === "accident" && Array.isArray(report.facility_damage_dtos)
      ? report.facility_damage_dtos.map((card) =>
        card.asset_group?.name ?? ""
      )
      : [],
  );
  const formDamageNames = distinct(
    letterFormDamageItems(report).map((item) => item.description),
  );
  const dynamicDamageNames = distinct(
    letterDynamicDamageItems(report).map((item) => item.description),
  );
  const causeNames = distinct([
    ...(report.equipment_damages ?? []).map((ref) => ref?.name ?? ""),
    ...letterDamageEquipmentNames(report),
  ]);
  return {
    reportNumber: letterReportNumber(report),
    type: letterSourceType(report, source),
    cause: causeNames.join("، "),
    occurredAt,
    stamp,
    place: placeParts.join("، "),
    equipmentName: equipmentNames.length
      ? equipmentNames.join("، ")
      : formDamageNames.length
      ? formDamageNames.join("، ")
      : dynamicDamageNames.length
      ? dynamicDamageNames.join("، ")
      : causeNames.join("، "),
    event: description ? `${description}${stamp ? ` (${stamp})` : ""}` : "",
    evidence: [sketch, ...files].filter(Boolean).join("؛ "),
    attachments: files.join("\n"),
    items,
  };
};

const mergeField = (
  sources: LetterSourceInfo[],
  key: "reportNumber" | "type" | "cause" | "place" | "equipmentName",
  separator: string,
): string =>
  distinct(
    sources.flatMap((info) =>
      info[key].split(separator).map((part) => part.trim())
    ),
  ).join(separator);

const mergeEvidence = (sources: LetterSourceInfo[]): string =>
  distinct(
    sources.flatMap((info) =>
      info.evidence.split("؛ ").map((part) => part.trim())
    ),
  ).join("؛ ");

const mergeAttachments = (sources: LetterSourceInfo[]): string =>
  distinct(
    sources.flatMap((info) =>
      info.attachments.split(/\r?\n/).map((line) => line.trim())
    ),
  ).join("\n");

export const mergeLetterSources = (
  sources: LetterSourceInfo[],
): LetterSourceInfo => {
  if (sources.length === 0) return emptyLetterSourceInfo();
  if (sources.length === 1) return sources[0];
  return {
    reportNumber: mergeField(sources, "reportNumber", " / "),
    type: mergeField(sources, "type", "، "),
    cause: mergeField(sources, "cause", "، "),
    occurredAt: "",
    stamp: "",
    place: mergeField(sources, "place", "؛ "),
    equipmentName: mergeField(sources, "equipmentName", "، "),
    event: sources.map((info) =>
      `${toPersianDigits(info.reportNumber)} — ${info.event || info.stamp}`
    ).join("؛ "),
    evidence: mergeEvidence(sources),
    attachments: mergeAttachments(sources),
    items: sources.flatMap((info) =>
      info.items.map((item) => ({
        ...item,
        sourceId: `${info.reportNumber}:${item.sourceId}`,
      }))
    ),
  };
};

export const letterSourceIncomplete = (info: LetterSourceInfo): boolean =>
  !info.items.length ||
  info.items.some((row) =>
    !row.description.trim() || !row.unit.trim() ||
    !validLetterQuantity(normalizeLetterQuantity(row.quantity))
  );

// ------------------------------------------------------------ draft & rows

export type LetterRow = {
  id: string;
  fromReport: boolean;
  sourceId: string;
  description: string;
  unit: string;
  quantity: string;
  amount: string;
  pricedQuantity: string;
};

export type LetterDraft = {
  reportId: string;
  fields: LetterFields;
  rows: LetterRow[];
};

let letterRowSequence = 0;

export const letterRowId = (): string => {
  letterRowSequence += 1;
  const random = Math.random().toString(36).slice(2, 8);
  return `row-${Date.now().toString(36)}-${letterRowSequence}-${random}`;
};

export const letterMakeRow = (
  item?: LetterSourceItem | null,
): LetterRow => ({
  id: letterRowId(),
  fromReport: Boolean(item),
  sourceId: item?.sourceId ?? "",
  description: item?.description ?? "",
  unit: item?.unit ?? "",
  quantity: normalizeLetterQuantity(item?.quantity ?? ""),
  amount: "",
  pricedQuantity: "",
});

export const letterNewDraft = (
  reportId: string,
  info: LetterSourceInfo,
  now: Date = new Date(),
): LetterDraft => ({
  reportId,
  fields: {
    insurer: "",
    branch: "",
    letterNumber: "",
    issueDate: letterToday(now),
    basis: "",
    evidence: info.evidence,
    event: info.event,
    location: info.place,
    damageSummary: null,
    attachments: info.attachments,
    bank: LETTER_DEFAULT_BANK,
    representative: "",
    phone: "",
    signer: "",
    signerRole: "مدیرعامل",
  },
  rows: info.items.map((item) => letterMakeRow(item)),
});

export const letterAutoSummary = (
  info: LetterSourceInfo,
  rows: LetterRow[],
): string => {
  const names = distinct(
    rows.filter((row) => row.fromReport).map((row) => row.description),
  );
  return names.join("، ") || info.equipmentName;
};

export const letterDisplayValue = (
  draft: LetterDraft,
  key: LetterFieldKey,
  info: LetterSourceInfo,
): string => {
  const value = draft.fields[key];
  if (key === "damageSummary" && value === null) {
    return letterAutoSummary(info, draft.rows);
  }
  return typeof value === "string" ? value : "";
};

export const letterFieldProblem = (
  field: LetterFieldDef,
  value: string,
): string => {
  if (!hasLetterText(value)) return field.empty ?? "";
  if (field.key === "issueDate" && !validLetterDate(value)) {
    return LETTER_DATE_ERROR;
  }
  if (
    field.key === "bank" &&
    !Object.hasOwn(LETTER_BANK_ACCOUNTS, value)
  ) {
    return field.empty ?? "";
  }
  const digits = toLatinDigits(value).trim();
  if (
    field.key === "phone" &&
    (!/^\+?[\d\s()\-]+$/.test(digits) ||
      !/^\d{7,15}$/.test(digits.replace(/\D/g, "")))
  ) {
    return LETTER_PHONE_ERROR;
  }
  return "";
};

export const letterRowProblem = (
  row: LetterRow,
  key: LetterRowKey,
): string => {
  if (key === "amount") {
    return positiveLetterAmount(row.amount) ? "" : LETTER_AMOUNT_ERROR;
  }
  if (key === "quantity") {
    return validLetterQuantity(row.quantity) ? "" : LETTER_QUANTITY_ERROR;
  }
  if (hasLetterText(row[key])) return "";
  return key === "unit" ? LETTER_UNIT_ERROR : LETTER_DESCRIPTION_ERROR;
};

export const letterNeedsReview = (row: LetterRow): boolean =>
  Boolean(row.amount) &&
  row.pricedQuantity !== canonicalLetterQuantity(row.quantity);

export type LetterAssessment = {
  values: Record<LetterFieldKey, string>;
  fieldErrors: Map<LetterFieldKey, string>;
  invalidRows: number;
  total: bigint;
  tableReady: boolean;
  ready: boolean;
};

export const letterAssess = (
  draft: LetterDraft,
  info: LetterSourceInfo,
): LetterAssessment => {
  const values = {} as Record<LetterFieldKey, string>;
  const fieldErrors = new Map<LetterFieldKey, string>();
  for (const field of LETTER_ALL_FIELDS) {
    const value = letterDisplayValue(draft, field.key, info).trim();
    values[field.key] = value;
    const error = letterFieldProblem(field, value);
    if (error) fieldErrors.set(field.key, error);
  }
  let total = BigInt(0);
  let invalidRows = 0;
  for (const row of draft.rows) {
    const keys = Object.keys(LETTER_ROW_FIELDS) as LetterRowKey[];
    if (keys.some((key) => letterRowProblem(row, key))) {
      invalidRows += 1;
    } else {
      total += BigInt(row.amount);
    }
  }
  const tableReady = draft.rows.length > 0 && invalidRows === 0;
  return {
    values,
    fieldErrors,
    invalidRows,
    total,
    tableReady,
    ready: fieldErrors.size === 0 && tableReady,
  };
};

export const letterValidationMessage = (
  data: LetterAssessment,
  rowCount: number,
): string => {
  const items: string[] = [];
  if (data.fieldErrors.size) {
    items.push(`${toPersianDigits(data.fieldErrors.size)} فیلد نامه`);
  }
  if (data.invalidRows) {
    items.push(`${toPersianDigits(data.invalidRows)} ردیف خسارت`);
  }
  const action = rowCount > 0
    ? "اطلاعات مشخص‌شده را تکمیل کنید."
    : "حداقل یک ردیف کامل به جدول اضافه کنید.";
  return items.length
    ? `${items.join(" و ")} نیاز به تکمیل یا اصلاح دارد. ${action}`
    : action;
};

// ------------------------------------------------------------ letter model

export type LetterModel = {
  bank: LetterBankAccount;
  company: {
    name: string;
    nationalId: string;
    economicId: string;
  };
  number: string;
  date: string;
  attachments: string[];
  addressee: string;
  salutation: string;
  paragraphs: string[];
  rows: string[][];
  totalLabel: string;
  amount: string;
  signer: string;
  signerRole: string;
};

export const letterModel = (
  draft: LetterDraft,
  data: LetterAssessment,
): LetterModel => {
  const values = data.values;
  const fill = (key: LetterFieldKey): string => values[key] || "—";
  const amount = showLetterMoney(data.total.toString());
  const date = validLetterDate(values.issueDate);
  const bank = LETTER_BANK_ACCOUNTS[values.bank as LetterBankId] ||
    LETTER_BANK_ACCOUNTS[LETTER_DEFAULT_BANK];
  return {
    bank: { ...bank },
    company: { ...LETTER_COMPANY_IDENTITY },
    number: values.letterNumber ? toPersianDigits(values.letterNumber) : "—",
    date: date ? toPersianDigits(date) : fill("issueDate"),
    attachments: values.attachments.split(/\r?\n/).map((line) => line.trim())
      .filter(hasLetterText),
    addressee: `شرکت محترم بیمه ${fill("insurer")}${
      values.branch ? ` – ${values.branch}` : ""
    }`,
    salutation: "با سلام و احترام؛",
    paragraphs: [
      `احتراماً، عطف به ${fill("basis")}، به استحضار می‌رساند بر اساس ${
        fill("evidence")
      }، در پی ${fill("event")} در ${fill("location")}، خساراتی به ${
        fill("damageSummary")
      } به مبلغ ${amount} ریال، به شرح جدول زیر، وارد گردیده است.`,
      `لذا خواهشمند است دستور فرمایید کارشناسان محترم آن شرکت نسبت به بررسی، تأیید میزان خسارت و پرداخت مبلغ مربوطه اقدام نموده و وجه مذکور را به شماره شبای ${
        isolate(bank.iban)
      } نزد ${bank.name}، شعبه ${bank.branch}، به نام ${bank.holder} واریز و فیش واریزی یا چک بانکی مربوطه را به نماینده این شرکت، آقای ${
        fill("representative")
      } به شماره تماس ${
        values.phone ? isolate(toPersianDigits(values.phone)) : "—"
      } تحویل فرمایند.`,
      `شایان ذکر است شناسه ملی شرکت آزادراه ${
        toPersianDigits(LETTER_COMPANY_IDENTITY.nationalId)
      } و کد اقتصادی آن ${
        toPersianDigits(LETTER_COMPANY_IDENTITY.economicId)
      } می‌باشد.`,
      "پیشاپیش از همکاری و مساعدت آن شرکت محترم سپاسگزاریم.",
    ],
    rows: draft.rows.map((row, index) => [
      toPersianDigits(index + 1),
      row.description.trim() || "—",
      row.unit.trim() || "—",
      validLetterQuantity(row.quantity)
        ? showLetterQuantity(canonicalLetterQuantity(row.quantity))
        : "—",
      positiveLetterAmount(row.amount) ? showLetterMoney(row.amount) : "—",
    ]),
    totalLabel: data.tableReady ? "جمع کل" : "جمع موقت",
    amount,
    signer: fill("signer"),
    signerRole: fill("signerRole"),
  };
};

export const letterMetadata = (
  letter: LetterModel,
): Array<[string, string]> => [
  ["تاریخ", letter.date],
  ["شماره", letter.number],
  ["پیوست", letter.attachments.length ? "دارد" : "ندارد"],
];

const letterParagraphHtml = (text: string): string =>
  text.split(/(\u2066[^\u2069]*\u2069)/).map((part, index) =>
    index % 2
      ? `<bdi dir="ltr" class="insurance-letter-token">${
        escapeHtml(part.slice(1, -1))
      }</bdi>`
      : escapeHtml(part)
  ).join("");

const letterCellsHtml = (values: string[]): string =>
  values.map((value, index) =>
    `<td class="${
      index === 1 ? "insurance-letter-desc" : ""
    }">${
      [0, 3, 4].includes(index)
        ? `<bdi dir="ltr">${escapeHtml(value)}</bdi>`
        : escapeHtml(value)
    }</td>`
  ).join("");

/** The letter as HTML, shared by the live preview and the print sheets. */
export const letterMarkup = (letter: LetterModel): string =>
  `<article class="insurance-letter" lang="fa" dir="rtl" aria-label="متن نامه بیمه">
    <header class="insurance-letterhead">
      <img width="1371" height="350" src="${LETTER_HEADER_SRC}" alt="${
    escapeHtml(LETTER_COMPANY)
  }، وابسته به بنیاد مستضعفان انقلاب اسلامی">
      <div class="insurance-letter-meta">${
    letterMetadata(letter).map(([label, value]) =>
      `<p><span>${escapeHtml(label)}:</span> <bdi dir="auto">${
        escapeHtml(value)
      }</bdi></p>`
    ).join("")
  }</div>
    </header>
    <div class="insurance-letter-body">
    <p class="insurance-addressee">${escapeHtml(letter.addressee)}</p>
    <p class="insurance-paragraph">${escapeHtml(letter.salutation)}</p>
    ${
    letter.paragraphs.map((paragraph) =>
      `<p class="insurance-paragraph">${letterParagraphHtml(paragraph)}</p>`
    ).join("")
  }
    <table class="insurance-letter-table" aria-label="جدول خسارت و جمع مبلغ">
      <colgroup><col style="width:8%"><col style="width:44%"><col style="width:11%"><col style="width:12%"><col style="width:25%"></colgroup>
      <thead><tr>${
    LETTER_COLUMN_TITLES.map((title) =>
      `<th scope="col">${escapeHtml(title)}</th>`
    ).join("")
  }</tr></thead>
      <tbody>${
    letter.rows.length
      ? letter.rows.map((row) => `<tr>${letterCellsHtml(row)}</tr>`).join("")
      : '<tr><td class="insurance-draft-empty" colspan="5">ردیفی ثبت نشده است.</td></tr>'
  }
        <tr class="insurance-letter-total"><th scope="row" colspan="4">${
    escapeHtml(letter.totalLabel)
  }</th><td><bdi dir="ltr">${escapeHtml(letter.amount)}</bdi></td></tr>
      </tbody>
    </table>
    <p class="insurance-signature">${escapeHtml(letter.signer)}<br>${
    escapeHtml(letter.signerRole)
  }</p>
    </div>
    <footer class="insurance-letterfoot"><img width="1371" height="350" src="${LETTER_FOOTER_SRC}" alt="نشانی و اطلاعات تماس شرکت، تصویر آزادراه و کد QR"></footer>
  </article>`;

// -------------------------------------------------------- draft storage

export type LetterIssued = {
  at: string;
  draft: LetterDraft;
  letter: LetterModel;
};

export type LetterRecord = {
  version: number;
  reportId: string;
  fields: LetterFields;
  rows: LetterRow[];
  issuedLetters: LetterIssued[];
  savedAt: string;
};

export type LetterStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

export const normalizeLetterIds = (ids: string[]): string[] => [
  ...new Set(
    (ids ?? []).map((id) => String(id).trim()).filter(Boolean),
  ),
].sort();

export const letterDraftKey = (ids: string[]): string =>
  `${LETTER_DRAFT_PREFIX}${normalizeLetterIds(ids).join("+")}`;

export const letterRecordRaw = (record: LetterRecord): string =>
  JSON.stringify(record);

export const letterDraftRecord = (
  draft: LetterDraft,
  issuedLetters: LetterIssued[],
  savedAt: string,
): LetterRecord => ({
  version: LETTER_DRAFT_VERSION,
  reportId: draft.reportId,
  fields: draft.fields,
  rows: draft.rows,
  issuedLetters,
  savedAt,
});

export const migrateLetterFields = (
  rawFields: Record<string, unknown>,
): LetterFields => {
  const priorIban = toLatinDigits(String(rawFields.iban ?? ""))
    .replace(/\s/g, "")
    .replace(/^IR/i, "");
  const bankValue = typeof rawFields.bank === "string" ? rawFields.bank : "";
  const bank = Object.hasOwn(LETTER_BANK_ACCOUNTS, bankValue)
    ? bankValue
    : (Object.keys(LETTER_BANK_ACCOUNTS) as LetterBankId[]).find((key) =>
      LETTER_BANK_ACCOUNTS[key].iban.slice(2) === priorIban
    ) ?? LETTER_DEFAULT_BANK;
  const fields = {} as Record<string, unknown>;
  for (const { key } of LETTER_ALL_FIELDS) {
    if (key === "damageSummary") {
      fields[key] = typeof rawFields.damageSummary === "string"
        ? rawFields.damageSummary
        : null;
    } else {
      fields[key] = typeof rawFields[key] === "string" ? rawFields[key] : "";
    }
  }
  fields.bank = bank;
  return fields as unknown as LetterFields;
};

export const supportedLetterRecord = (
  record: unknown,
  reportId: string,
): record is LetterRecord => {
  if (!record || typeof record !== "object") return false;
  const candidate = record as Record<string, unknown>;
  if (candidate.version !== LETTER_DRAFT_VERSION) return false;
  if (candidate.reportId !== reportId) return false;
  if (
    typeof candidate.savedAt !== "string" ||
    !Number.isFinite(Date.parse(candidate.savedAt))
  ) {
    return false;
  }
  const fields = candidate.fields;
  if (!fields || typeof fields !== "object") return false;
  const fieldRecord = fields as Record<string, unknown>;
  const fieldsOk = LETTER_ALL_FIELDS.every(({ key }) => {
    if (key === "bank") {
      return typeof fieldRecord.bank === "string" ||
        fieldRecord.bank === undefined;
    }
    if (key === "damageSummary") {
      return typeof fieldRecord.damageSummary === "string" ||
        fieldRecord.damageSummary === null;
    }
    return typeof fieldRecord[key] === "string";
  });
  if (!fieldsOk) return false;
  if (!Array.isArray(candidate.rows)) return false;
  const rowKeys = [
    "id",
    "sourceId",
    "description",
    "unit",
    "quantity",
    "amount",
    "pricedQuantity",
  ];
  const rowsOk = candidate.rows.every((row) => {
    if (!row || typeof row !== "object") return false;
    const rowRecord = row as Record<string, unknown>;
    if (typeof rowRecord.fromReport !== "boolean") return false;
    if (!rowKeys.every((key) => typeof rowRecord[key] === "string")) {
      return false;
    }
    if (!/^[\w-]+$/.test(rowRecord.id as string)) return false;
    if (
      rowRecord.amount &&
      !POSITIVE_INTEGER.test(rowRecord.amount as string)
    ) {
      return false;
    }
    return true;
  });
  if (!rowsOk) return false;
  const ids = candidate.rows.map((row) => (row as LetterRow).id);
  return new Set(ids).size === ids.length;
};

export type LetterDraftRead = {
  record: LetterRecord | null;
  raw: string | null;
  notice: string;
};

export const readLetterDraft = (
  storage: LetterStorage | null,
  key: string,
  reportId: string,
): LetterDraftRead => {
  let raw: string | null = null;
  try {
    if (!storage) throw new Error("storage unavailable");
    raw = storage.getItem(key);
  } catch {
    return { record: null, raw: null, notice: LETTER_NOTICES.unavailable };
  }
  if (!raw) return { record: null, raw: null, notice: "" };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!supportedLetterRecord(parsed, reportId)) {
      throw new Error("unsupported record");
    }
    const record: LetterRecord = {
      version: LETTER_DRAFT_VERSION,
      reportId,
      fields: migrateLetterFields(parsed.fields as Record<string, unknown>),
      rows: parsed.rows as LetterRow[],
      issuedLetters: Array.isArray(parsed.issuedLetters)
        ? parsed.issuedLetters as LetterIssued[]
        : [],
      savedAt: parsed.savedAt as string,
    };
    return { record, raw, notice: "" };
  } catch {
    return { record: null, raw, notice: LETTER_NOTICES.unsupported };
  }
};

export type LetterWriteResult =
  | { ok: true; raw: string; record: LetterRecord }
  | { ok: false; message: string };

export const writeLetterDraft = (
  storage: LetterStorage | null,
  key: string,
  record: LetterRecord,
  expectedRaw: string | null,
): LetterWriteResult => {
  try {
    if (!storage) throw new Error("storage unavailable");
    if (storage.getItem(key) !== expectedRaw) {
      return { ok: false, message: LETTER_NOTICES.conflict };
    }
    const raw = letterRecordRaw(record);
    storage.setItem(key, raw);
    return { ok: true, raw, record };
  } catch {
    return { ok: false, message: LETTER_NOTICES.saveFailed };
  }
};

export const letterDraftDirty = (
  draft: LetterDraft,
  savedState: string,
): boolean => JSON.stringify(draft) !== savedState;

export const sameLetterDraft = (left: LetterDraft, right: LetterDraft): boolean =>
  JSON.stringify(left) === JSON.stringify(right);

export const letterIssuedForDraft = (
  issuedLetters: LetterIssued[],
  draft: LetterDraft,
): LetterIssued | null =>
  [...issuedLetters].reverse().find((item) =>
    sameLetterDraft(item.draft, draft)
  ) ?? null;

// ------------------------------------------------------------ OOXML / ZIP

const xmlText = (value: unknown): string =>
  escapeHtml(
    String(value ?? "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, ""),
  );

export const letterDocxFilename = (reportNumber: string): string => {
  const safeNumber = String(reportNumber ?? "").replace(/[^\w-]/g, "_");
  return `Nejat_Insurance_${safeNumber}.docx`;
};

export const letterDocxFiles = (
  letter: LetterModel,
  columnTitles: readonly string[] = LETTER_COLUMN_TITLES,
  images: { header: Uint8Array; footer: Uint8Array },
): Record<string, string | Uint8Array> => {
  const office =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const declaration =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const letterFonts =
    '<w:rFonts w:ascii="B Nazanin" w:hAnsi="B Nazanin" w:eastAsia="B Nazanin" w:cs="B Nazanin"/>';

  function paragraph(
    value: string,
    {
      align = "start",
      bold = false,
      after = 100,
      keepNext = false,
      ltr = false,
      size = 28,
      line = 348,
    }: {
      align?: "start" | "center" | "end" | "both" | "right";
      bold?: boolean;
      after?: number;
      keepNext?: boolean;
      ltr?: boolean;
      size?: number;
      line?: number;
    } = {},
  ): string {
    const run = (body: string, direction: boolean): string =>
      `<w:r><w:rPr>${letterFonts}${
        bold ? "<w:b/><w:bCs/>" : ""
      }<w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:rtl w:val="${
        direction ? 0 : 1
      }"/></w:rPr>${body}</w:r>`;
    const runs = value.split(/\r?\n/).map((lineText) =>
      lineText.split(/(\u2066[^\u2069]*\u2069)/).map((part, index) => {
        if (!part) return "";
        const isolated = index % 2 === 1;
        const text = isolated ? part.slice(1, -1) : part;
        return run(
          `<w:t xml:space="preserve">${xmlText(text)}</w:t>`,
          ltr || isolated,
        );
      }).join("")
    ).join(run("<w:br/>", ltr));
    return `<w:p><w:pPr>${keepNext ? "<w:keepNext/>" : ""}<w:bidi/><w:spacing w:after="${after}" w:line="${line}" w:lineRule="auto"/>
      <w:jc w:val="${align}"/></w:pPr>${runs}</w:p>`;
  }

  const widths = [850, 4250, 1100, 1150, 2856];
  const tableWidth = widths.reduce((sum, width) => sum + width, 0);
  const borders = ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((edge) => `<w:${edge} w:val="single" w:sz="6" w:color="808080"/>`)
    .join("");
  const shading = '<w:shd w:val="clear" w:fill="EEF2F4"/>';

  function tableRow(
    values: string[],
    head = false,
    total = false,
  ): string {
    const columns = values.map((value, index) => {
      const span = total && index === 0;
      const column = total && index === 1 ? 4 : index;
      const width = span ? tableWidth - widths[4] : widths[column];
      return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${
        span ? '<w:gridSpan w:val="4"/>' : ""
      }
        ${head || total ? shading : ""}<w:vAlign w:val="center"/></w:tcPr>
        ${
        paragraph(value, {
          align: !head && !total && column === 1 ? "start" : "center",
          bold: head || total,
          after: 0,
          size: 24,
          line: 336,
          ltr: !head && (column === 4 || (!total && [0, 3].includes(column))),
        })
      }</w:tc>`;
    }).join("");
    return `<w:tr><w:trPr><w:cantSplit/>${
      head ? "<w:tblHeader/>" : ""
    }</w:trPr>${columns}</w:tr>`;
  }

  const table = `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="${tableWidth}" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders>
    <w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="65" w:type="dxa"/><w:left w:w="90" w:type="dxa"/>
    <w:bottom w:w="65" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr>
    <w:tblGrid>${
    widths.map((width) => `<w:gridCol w:w="${width}"/>`).join("")
  }</w:tblGrid>
    ${tableRow([...columnTitles], true)}${
    letter.rows.map((row) => tableRow(row)).join("")
  }${tableRow([letter.totalLabel, letter.amount], false, true)}
    </w:tbl>`;

  const documentXml = `${declaration}<w:document xmlns:w="${ns}" xmlns:r="${office}"><w:body>
    ${paragraph(letter.addressee, { bold: true, keepNext: true })}
    ${paragraph(letter.salutation, { keepNext: true })}
    ${
    letter.paragraphs.map((text) =>
      paragraph(text, { align: "both" })
    ).join("")
  }
    ${table}
    ${
    paragraph(`${letter.signer}\n${letter.signerRole}`, {
      align: "end",
      bold: true,
    })
  }
    <w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/>
    <w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="3345" w:right="567" w:bottom="3260" w:left="567"
    w:header="194" w:footer="0" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>`;

  const stylesXml = `${declaration}<w:styles xmlns:w="${ns}"><w:docDefaults><w:rPrDefault><w:rPr>
    ${letterFonts}<w:sz w:val="28"/><w:szCs w:val="28"/>
    <w:lang w:val="fa-IR" w:bidi="fa-IR"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`;

  const wp =
    "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
  const a = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const pic = "http://schemas.openxmlformats.org/drawingml/2006/picture";
  const cx = 7560000;
  const cy = Math.round(cx * 350 / 1371);

  function pageArtwork(name: string, id: number, y: number): string {
    return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="0" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1">
      <wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH>
      <wp:positionV relativeFrom="page"><wp:posOffset>${y}</wp:posOffset></wp:positionV>
      <wp:extent cx="${cx}" cy="${cy}"/><wp:wrapNone/><wp:docPr id="${id}" name="${name}"/>
      <a:graphic><a:graphicData uri="${pic}"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="${name}.png"/><pic:cNvPicPr/></pic:nvPicPr>
      <pic:blipFill><a:blip r:embed="rIdImage"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
      <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
      </pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
  }

  const artworkNamespaces =
    `xmlns:w="${ns}" xmlns:r="${office}" xmlns:wp="${wp}" xmlns:a="${a}" xmlns:pic="${pic}"`;
  const metadataRun = (value: string, rtl: boolean): string =>
    `<w:r><w:rPr>${letterFonts}<w:b/><w:bCs/><w:sz w:val="18"/><w:szCs w:val="18"/><w:rtl w:val="${
      Number(rtl)
    }"/></w:rPr><w:t xml:space="preserve">${xmlText(value)}</w:t></w:r>`;
  const metadata = letterMetadata(letter).map(([label, value], index) =>
    `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="252" w:lineRule="atLeast"/>
      <w:bidi w:val="0"/><w:ind w:left="650" w:right="8350"/><w:jc w:val="right"/></w:pPr>
      ${index === 0 ? pageArtwork("Letterhead", 1, 0) : ""}
      ${metadataRun(value, index === 2)}${
      metadataRun("\u200e ", false)
    }${metadataRun(label + ":", true)}</w:p>`
  ).join("");
  const relationships = (id: string, type: string, target: string): string =>
    `${declaration}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="${id}" Type="${office}/${type}" Target="${target}"/></Relationships>`;

  return {
    "[Content_Types].xml":
      `${declaration}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Default Extension="png" ContentType="image/png"/>
      <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
      <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
      <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
      <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
      </Types>`,
    "_rels/.rels":
      `${declaration}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId1" Type="${office}/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/document.xml": documentXml,
    "word/_rels/document.xml.rels":
      `${declaration}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId1" Type="${office}/styles" Target="styles.xml"/>
      <Relationship Id="rIdHeader" Type="${office}/header" Target="header1.xml"/>
      <Relationship Id="rIdFooter" Type="${office}/footer" Target="footer1.xml"/></Relationships>`,
    "word/header1.xml": `${declaration}<w:hdr ${artworkNamespaces}>${metadata}</w:hdr>`,
    "word/footer1.xml":
      `${declaration}<w:ftr ${artworkNamespaces}><w:p><w:pPr><w:spacing w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>${
        pageArtwork("Contact", 2, 10692000 - cy)
      }</w:p></w:ftr>`,
    "word/_rels/header1.xml.rels": relationships(
      "rIdImage",
      "image",
      "media/letterhead.png",
    ),
    "word/_rels/footer1.xml.rels": relationships(
      "rIdImage",
      "image",
      "media/contact.png",
    ),
    "word/media/letterhead.png": images.header,
    "word/media/contact.png": images.footer,
    "word/styles.xml": stylesXml,
  };
};

const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
};

/**
 * Stored (uncompressed) ZIP. No compressor or CDN is needed, which keeps the
 * Word export working offline and dependency-free.
 */
export const storedZipBytes = (
  files: Record<string, string | Uint8Array>,
): Uint8Array => {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const directoryParts: Uint8Array[] = [];
  let offset = 0;
  let directorySize = 0;
  const names = Object.keys(files);

  for (const fileName of names) {
    const name = encoder.encode(fileName);
    const contents = files[fileName];
    const data = contents instanceof Uint8Array
      ? contents
      : encoder.encode(contents);
    const crc = crc32(data);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(12, 33, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    localParts.push(new Uint8Array(local.buffer), name, data);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(8, 0x0800, true);
    central.setUint16(14, 33, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, data.length, true);
    central.setUint32(24, data.length, true);
    central.setUint16(28, name.length, true);
    central.setUint32(42, offset, true);
    directoryParts.push(new Uint8Array(central.buffer), name);
    directorySize += central.byteLength + name.length;
    offset += local.byteLength + name.length + data.length;
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, names.length, true);
  end.setUint16(10, names.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);

  const parts = [
    ...localParts,
    ...directoryParts,
    new Uint8Array(end.buffer),
  ];
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let position = 0;
  for (const part of parts) {
    output.set(part, position);
    position += part.length;
  }
  return output;
};

/** Convenience for the editor: the complete `.docx` bytes. */
export const letterDocxBytes = (
  letter: LetterModel,
  images: { header: Uint8Array; footer: Uint8Array },
): Uint8Array =>
  storedZipBytes(letterDocxFiles(letter, LETTER_COLUMN_TITLES, images));
