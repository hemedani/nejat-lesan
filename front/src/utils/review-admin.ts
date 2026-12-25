import { parseJalaliInput } from "@/utils/review-queue";

/**
 * Pure helpers for the superadmin surface (FR-019/FR-020).
 *
 * Mirrors `back/src/shared/reviewAdminPolicy.ts` for validation and numbering
 * so the modal can refuse before a round trip while the backend remains the
 * authority. Also owns the audit filtering, pagination and CSV generation used
 * by the history view — all pure, so they are asserted without a browser.
 */

export type AdminNumbering = {
  damage: string;
  crash: string;
  defect: string;
  next: number;
};

export type AdminReportTypeKey = "damage" | "crash" | "defect";

export type AdminAuditChange = {
  path: string;
  before: string;
  after: string;
  targetId?: string;
};

export type AdminAuditEvent = {
  id: string;
  action: string;
  user: string;
  at: string;
  note?: string;
  annotation?: string;
  changes?: AdminAuditChange[];
  settings?: boolean;
  reportId?: string;
  reportNumber?: string;
  entityType?: string;
  entityId?: string;
};

export type AdminAuditFilters = {
  query?: string;
  action?: string;
  user?: string;
  dateFrom?: string;
  dateTo?: string;
};

export type AdminTab = "users" | "lists" | "numbering" | "cases" | "archive";

export type AdminListKey = "collision" | "equipment" | "vehicle";

export type AdminUser = {
  _id: string;
  first_name: string;
  last_name?: string;
  level: string;
  is_active: boolean;
  personnel_code?: string;
};

export type AdminListItem = { _id: string; label: string };

export type AdminArchiveRow = {
  _id: string;
  source: "accident" | "incident_report";
  report_id?: string;
  serial?: number | null;
  group_title?: string;
  review_status?: string;
  reason?: string;
  by?: string;
  at?: string;
};

export type AdminCaseState = {
  archived: boolean;
  archive: { reason: string; by: string; at: string } | null;
};

export const ADMIN_NUMBERING_DEFAULTS: AdminNumbering = {
  damage: "22",
  crash: "21",
  defect: "32",
  next: 19,
};

export const ADMIN_ROLE_LEVELS = ["Manager", "Ghost"] as const;

export const ADMIN_ROLE_LABELS: Record<string, string> = {
  Manager: "مدیر سامانه",
  Ghost: "دسترسی کامل",
};

export const ADMIN_LIST_TITLES: Record<AdminListKey, string> = {
  collision: "برخورد",
  equipment: "تجهیزات",
  vehicle: "وسیله نقلیه",
};

export const ADMIN_TAB_LABELS: Record<AdminTab, string> = {
  users: "کاربران و نقش‌ها",
  lists: "فهرست‌های پایه",
  numbering: "شماره‌گذاری",
  cases: "پرونده‌های فعال",
  archive: "بایگانی مدیریت",
};

export const ADMIN_TABS: AdminTab[] = [
  "users",
  "lists",
  "numbering",
  "cases",
  "archive",
];

export const ADMIN_AUDIT_PAGE_SIZE = 12;
export const ADMIN_AUDIT_ALL = "all";
export const ADMIN_AUDIT_CSV_FILENAME = "Patrol_Audit.csv";
export const ADMIN_AUDIT_CSV_HEADERS = [
  "شماره گزارش",
  "زمان",
  "کاربر",
  "عملیات",
  "توضیحات",
  "یادداشت ممیزی",
  "فیلد",
  "مقدار قبلی",
  "مقدار جدید",
];
export const ADMIN_AUDIT_DATE_ERROR =
  "تاریخ شمسی را مانند ۱۴۰۵/۰۸/۲۸ وارد کنید.";
export const ADMIN_AUDIT_RANGE_ERROR = "بازه تاریخ وارونه است.";

export const ADMIN_MESSAGES = {
  reasonRequired: "ثبت دلیل الزامی است.",
  renumberInvalid: "شماره معتبر و دلیل تغییر را وارد کنید.",
  renumberDuplicate: "شماره جدید باید متمایز و یکتا باشد.",
  numberingPrefix: "هر پیشوند باید دو رقمی باشد.",
  numberingDistinct: "پیشوند انواع گزارش باید متمایز باشد.",
  numberingNext: "شماره ترتیبی باید بین ۱ و ۹۹۹۹۹ باشد.",
  userName: "نام کاربر الزامی است.",
  userRole: "نقش کاربر معتبر نیست.",
  userLastActive: "برای هر نقش دست‌کم یک کاربر فعال لازم است.",
  listLabel: "مقدار فهرست الزامی است.",
  listDuplicate: "این مقدار قبلاً در فهرست ثبت شده است.",
  listCanonical: "فهرست نهایی انواع برخورد قابل تغییر نیست.",
  noteRequired: "متن یادداشت الزامی است.",
  archiveLocked: "این گزارش بایگانی‌شده است و قابل ویرایش نیست.",
} as const;

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export const toAsciiDigits = (value: string): string => {
  let out = "";
  for (const char of String(value ?? "")) {
    const persian = PERSIAN_DIGITS.indexOf(char);
    if (persian >= 0) {
      out += String(persian);
      continue;
    }
    const arabic = ARABIC_DIGITS.indexOf(char);
    out += arabic >= 0 ? String(arabic) : char;
  }
  return out;
};

export const toPersianDigits = (value: string | number): string =>
  String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]);

export const normalizeAdminLabel = (value: string): string =>
  String(value ?? "")
    .replace(/[يی]/g, "ی")
    .replace(/[كک]/g, "ک")
    .replace(/\u200c/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

export const isAdminLevel = (level?: string | null): boolean =>
  level === "Manager" || level === "Ghost";

export const adminRoleLabel = (level?: string | null): string =>
  level ? ADMIN_ROLE_LABELS[level] ?? level : "—";

export const normalizeAdminNumbering = (
  input: Record<string, unknown>,
): { numbering?: AdminNumbering; error?: string } => {
  const damage = toAsciiDigits(String(input.damage ?? "").trim());
  const crash = toAsciiDigits(String(input.crash ?? "").trim());
  const defect = toAsciiDigits(String(input.defect ?? "").trim());
  const prefixes = [damage, crash, defect];
  if (!prefixes.every((prefix) => /^\d{2}$/.test(prefix))) {
    return { error: ADMIN_MESSAGES.numberingPrefix };
  }
  if (new Set(prefixes).size !== prefixes.length) {
    return { error: ADMIN_MESSAGES.numberingDistinct };
  }
  const nextRaw = toAsciiDigits(String(input.next ?? "").trim());
  if (!/^\d{1,5}$/.test(nextRaw)) {
    return { error: ADMIN_MESSAGES.numberingNext };
  }
  const next = Number(nextRaw);
  if (!Number.isInteger(next) || next < 1 || next > 99999) {
    return { error: ADMIN_MESSAGES.numberingNext };
  }
  return { numbering: { damage, crash, defect, next } };
};

const NUMBERING_LABELS: Record<keyof AdminNumbering, string> = {
  damage: "پیشوند تصادف با آسیب",
  crash: "پیشوند تصادف بدون آسیب",
  defect: "پیشوند خرابی تجهیزات",
  next: "شماره ترتیبی بعدی",
};

export const numberingChanges = (
  before: AdminNumbering,
  after: AdminNumbering,
): AdminAuditChange[] => {
  const changes: AdminAuditChange[] = [];
  const keys: Array<keyof AdminNumbering> = [
    "damage",
    "crash",
    "defect",
    "next",
  ];
  for (const key of keys) {
    if (before[key] === after[key]) continue;
    changes.push({
      path: NUMBERING_LABELS[key],
      before: toPersianDigits(before[key]),
      after: toPersianDigits(after[key]),
    });
  }
  return changes;
};

export const suggestReportNumber = ({
  numbering,
  typeKey,
  year,
  existing,
}: {
  numbering: AdminNumbering;
  typeKey: AdminReportTypeKey;
  year: string | number;
  existing: Iterable<string>;
}): { proposal: string; sequence: number } => {
  const taken = existing instanceof Set
    ? existing
    : new Set<string>(existing as Iterable<string>);
  const prefix = numbering[typeKey];
  let sequence = numbering.next;
  let proposal = "";
  do {
    proposal = `${prefix}-${String(year)}2256${
      String(sequence).padStart(3, "0")
    }`;
    sequence += 1;
  } while (taken.has(proposal));
  return { proposal, sequence };
};

export const renumberError = ({
  current,
  next,
  reason,
  taken,
}: {
  current: string;
  next: string;
  reason?: string;
  taken: Iterable<string>;
}): string | null => {
  const number = toAsciiDigits(String(next ?? "").trim());
  const note = String(reason ?? "").trim();
  if (!/^\d{2}-\d{7,15}$/.test(number) || !note) {
    return ADMIN_MESSAGES.renumberInvalid;
  }
  const used = taken instanceof Set
    ? taken
    : new Set<string>(taken as Iterable<string>);
  if (number === current || used.has(number)) {
    return ADMIN_MESSAGES.renumberDuplicate;
  }
  return null;
};

export const archiveReasonError = (reason?: string): string | null =>
  String(reason ?? "").trim() ? null : ADMIN_MESSAGES.reasonRequired;

export type AdminUserLike = {
  _id: string;
  level?: string;
  is_active?: boolean;
};

export const userEditError = ({
  users,
  editingId,
  next,
}: {
  users: AdminUserLike[];
  editingId?: string;
  next: {
    first_name: string;
    last_name?: string;
    level: string;
    is_active: boolean;
  };
}): string | null => {
  if (!String(next.first_name ?? "").trim()) {
    return ADMIN_MESSAGES.userName;
  }
  if (next.level !== "Manager" && next.level !== "Ghost") {
    return ADMIN_MESSAGES.userRole;
  }
  const managed = new Set<string>(ADMIN_ROLE_LEVELS);
  const presentRoles = new Set<string>();
  for (const user of users) {
    if (user.level && managed.has(user.level)) presentRoles.add(user.level);
  }
  presentRoles.add(next.level);
  const nextUsers = users.map((user) =>
    String(user._id) === String(editingId ?? "")
      ? { ...user, level: next.level, is_active: next.is_active }
      : user
  );
  if (
    editingId && !users.some((user) => String(user._id) === String(editingId))
  ) {
    nextUsers.push({
      _id: editingId,
      level: next.level,
      is_active: next.is_active,
    });
  }
  for (const role of presentRoles) {
    const hasActive = nextUsers.some((user) =>
      user.level === role && user.is_active !== false
    );
    if (!hasActive) return ADMIN_MESSAGES.userLastActive;
  }
  return null;
};

export const listItemError = ({
  items,
  editingId,
  label,
}: {
  items: Array<{ _id: string; label: string }>;
  editingId?: string;
  label: string;
}): string | null => {
  const text = String(label ?? "").trim();
  if (!text) return ADMIN_MESSAGES.listLabel;
  const key = normalizeAdminLabel(text);
  const duplicate = items.some((item) =>
    String(item._id) !== String(editingId ?? "") &&
    normalizeAdminLabel(item.label) === key
  );
  if (duplicate) return ADMIN_MESSAGES.listDuplicate;
  return null;
};

// ---------------------------------------------------------------------------
// Audit filtering, pagination and CSV
// ---------------------------------------------------------------------------

const TEHRAN_DATE = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The Tehran civil day (`YYYY-MM-DD`) an ISO instant falls on. */
export const tehranCivilDay = (at: string): string | undefined => {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return undefined;
  const parts = TEHRAN_DATE.formatToParts(date);
  const pick = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const year = pick("year");
  const month = pick("month");
  const day = pick("day");
  if (!year || !month || !day) return undefined;
  return `${year.padStart(4, "0")}-${month.padStart(2, "0")}-${
    day.padStart(2, "0")
  }`;
};

const filterDay = (value?: string): string | undefined => {
  const parsed = parseJalaliInput(value?.trim());
  if (!parsed) return undefined;
  return `${String(parsed.year).padStart(4, "0")}-${
    String(parsed.month).padStart(2, "0")
  }-${String(parsed.day).padStart(2, "0")}`;
};

export const auditDateWarning = ({
  dateFrom,
  dateTo,
}: Pick<AdminAuditFilters, "dateFrom" | "dateTo">): string | null => {
  const fromText = String(dateFrom ?? "").trim();
  const toText = String(dateTo ?? "").trim();
  const from = fromText ? filterDay(fromText) : undefined;
  const to = toText ? filterDay(toText) : undefined;
  if ((fromText && !from) || (toText && !to)) {
    return ADMIN_AUDIT_DATE_ERROR;
  }
  if (from && to && from > to) return ADMIN_AUDIT_RANGE_ERROR;
  return null;
};

export const matchingAdminAudit = (
  events: AdminAuditEvent[],
  filters: AdminAuditFilters,
): AdminAuditEvent[] => {
  const action = filters.action && filters.action !== ADMIN_AUDIT_ALL
    ? filters.action
    : undefined;
  const user = filters.user && filters.user !== ADMIN_AUDIT_ALL
    ? filters.user
    : undefined;
  const query = normalizeAdminLabel(filters.query ?? "");
  const from = filterDay(filters.dateFrom);
  const to = filterDay(filters.dateTo);

  return (events ?? []).filter((event) => {
    if (action && event.action !== action) return false;
    if (user && event.user !== user) return false;
    if (from || to) {
      const day = tehranCivilDay(event.at);
      if (!day) return false;
      if (from && day < from) return false;
      if (to && day > to) return false;
    }
    if (!query) return true;
    const haystack = normalizeAdminLabel([
      event.action,
      event.user,
      event.note ?? "",
      event.annotation ?? "",
      event.reportNumber ?? "",
      ...(event.changes ?? []).map((change) =>
        `${change.path} ${change.before} ${change.after}`
      ),
    ].join(" "));
    return haystack.includes(query);
  });
};

export const adminAuditActions = (events: AdminAuditEvent[]): string[] =>
  [...new Set((events ?? []).map((event) => event.action).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "fa"));

export const adminAuditUsers = (events: AdminAuditEvent[]): string[] =>
  [...new Set((events ?? []).map((event) => event.user).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "fa"));

export const paginateAdminAudit = (
  events: AdminAuditEvent[],
  page: number,
): {
  rows: AdminAuditEvent[];
  page: number;
  pageCount: number;
  total: number;
} => {
  const total = (events ?? []).length;
  const pageCount = Math.max(1, Math.ceil(total / ADMIN_AUDIT_PAGE_SIZE));
  const requested = Number.isFinite(page) ? Math.floor(page) : 1;
  const current = Math.min(Math.max(1, requested), pageCount);
  const start = (current - 1) * ADMIN_AUDIT_PAGE_SIZE;
  return {
    rows: events.slice(start, start + ADMIN_AUDIT_PAGE_SIZE),
    page: current,
    pageCount,
    total,
  };
};

export const formatAuditTime = (at: string): string => {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return String(at ?? "");
  return date.toLocaleString("fa-IR", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const adminAuditCsvRows = (
  events: AdminAuditEvent[],
): string[][] => {
  const rows: string[][] = [];
  for (const event of events ?? []) {
    const base = [
      event.reportNumber ||
      (event.settings ? "مدیریت سامانه" : event.reportId || ""),
      formatAuditTime(event.at),
      event.user ?? "",
      event.action ?? "",
      event.note ?? "",
      event.annotation ?? "",
    ];
    const changes = event.changes ?? [];
    if (changes.length) {
      for (const change of changes) {
        rows.push([
          ...base,
          change.path ?? "",
          change.before ?? "",
          change.after ?? "",
        ]);
      }
    } else {
      rows.push([...base]);
    }
  }
  return rows;
};

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

const csvCell = (value: string): string => {
  let text = String(value ?? "");
  if (CSV_FORMULA_PREFIX.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

export const adminAuditCsvText = (events: AdminAuditEvent[]): string => {
  const lines = [
    ADMIN_AUDIT_CSV_HEADERS,
    ...adminAuditCsvRows(events),
  ].map((row) => row.map(csvCell).join(","));
  return `\ufeff${lines.join("\r\n")}\r\n`;
};
