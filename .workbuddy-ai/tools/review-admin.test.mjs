/**
 * Assertions for the pure admin/audit helpers.
 *
 * These functions decide validation messages, audit filtering, pagination and
 * the CSV a superadmin hands to an auditor, so a silent drift is a wrong
 * refusal or a wrong export rather than a visible crash.
 */

import {
  ADMIN_AUDIT_CSV_FILENAME,
  ADMIN_AUDIT_CSV_HEADERS,
  ADMIN_AUDIT_DATE_ERROR,
  ADMIN_AUDIT_PAGE_SIZE,
  ADMIN_AUDIT_RANGE_ERROR,
  ADMIN_MESSAGES,
  ADMIN_NUMBERING_DEFAULTS,
  ADMIN_TAB_LABELS,
  ADMIN_TABS,
  adminAuditActions,
  adminAuditCsvRows,
  adminAuditCsvText,
  adminAuditUsers,
  adminRoleLabel,
  archiveReasonError,
  auditDateWarning,
  isAdminLevel,
  listItemError,
  matchingAdminAudit,
  normalizeAdminLabel,
  normalizeAdminNumbering,
  numberingChanges,
  paginateAdminAudit,
  renumberError,
  suggestReportNumber,
  tehranCivilDay,
  toAsciiDigits,
  toPersianDigits,
  userEditError,
} from "./review-admin.js";

let pass = 0;
const failures = [];

function eq(label, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) pass++;
  else failures.push(`${label}\n     expected ${e}\n     actual   ${a}`);
}

// ---------------------------------------------------------------- constants
eq("tab labels cover every tab", ADMIN_TABS.every((tab) => Boolean(ADMIN_TAB_LABELS[tab])), true);
eq("csv filename", ADMIN_AUDIT_CSV_FILENAME, "Patrol_Audit.csv");
eq("csv headers", ADMIN_AUDIT_CSV_HEADERS, [
  "شماره گزارش",
  "زمان",
  "کاربر",
  "عملیات",
  "توضیحات",
  "یادداشت ممیزی",
  "فیلد",
  "مقدار قبلی",
  "مقدار جدید",
]);
eq("page size", ADMIN_AUDIT_PAGE_SIZE, 12);
eq("default numbering", ADMIN_NUMBERING_DEFAULTS, { damage: "22", crash: "21", defect: "32", next: 19 });

// ------------------------------------------------------------------- digits
eq("ascii digits", toAsciiDigits("۱۲۳٤٥"), "12345");
eq("persian digits", toPersianDigits("21-1405"), "۲۱-۱۴۰۵");
eq("label normalisation", normalizeAdminLabel("  برخورد\u200cرگباري "), "برخورد رگباری");
eq("admin levels", [isAdminLevel("Manager"), isAdminLevel("Ghost"), isAdminLevel("Patrol")], [true, true, false]);
eq("role labels", [adminRoleLabel("Manager"), adminRoleLabel("Ghost"), adminRoleLabel("X")], ["مدیر سامانه", "دسترسی کامل", "X"]);

// ---------------------------------------------------------------- numbering
eq(
  "valid numbering normalises digits",
  normalizeAdminNumbering({ damage: "۲۳", crash: "۲۱", defect: "۳۲", next: "۲۰" }),
  { numbering: { damage: "23", crash: "21", defect: "32", next: 20 } },
);
eq(
  "prefix must be two digits",
  normalizeAdminNumbering({ damage: "2", crash: "21", defect: "32", next: 19 }).error,
  ADMIN_MESSAGES.numberingPrefix,
);
eq(
  "prefixes must be distinct",
  normalizeAdminNumbering({ damage: "22", crash: "22", defect: "32", next: 19 }).error,
  ADMIN_MESSAGES.numberingDistinct,
);
eq(
  "next bounds",
  normalizeAdminNumbering({ damage: "22", crash: "21", defect: "32", next: 0 }).error,
  ADMIN_MESSAGES.numberingNext,
);
eq(
  "numbering changes list only changed keys",
  numberingChanges(ADMIN_NUMBERING_DEFAULTS, { damage: "23", crash: "21", defect: "32", next: 19 }),
  [{ path: "پیشوند تصادف با آسیب", before: "۲۲", after: "۲۳" }],
);
eq(
  "suggestion skips taken numbers",
  suggestReportNumber({
    numbering: ADMIN_NUMBERING_DEFAULTS,
    typeKey: "damage",
    year: 2026,
    existing: ["22-20262256019", "22-20262256020"],
  }),
  { proposal: "22-20262256021", sequence: 22 },
);
eq(
  "renumber refuses invalid format and empty reason",
  renumberError({ current: "21-20262256019", next: "bad", reason: "x", taken: [] }),
  ADMIN_MESSAGES.renumberInvalid,
);
eq(
  "renumber refuses missing reason",
  renumberError({ current: "21-20262256019", next: "21-20262256020", reason: " ", taken: [] }),
  ADMIN_MESSAGES.renumberInvalid,
);
eq(
  "renumber refuses same or taken number",
  renumberError({
    current: "21-20262256019",
    next: "21-20262256020",
    reason: "x",
    taken: ["21-20262256020"],
  }),
  ADMIN_MESSAGES.renumberDuplicate,
);
eq(
  "renumber accepts a fresh Persian-digit number",
  renumberError({
    current: "21-20262256019",
    next: "۲۱-۲۰۲۶۲۲۵۶۰۲۰",
    reason: "x",
    taken: [],
  }),
  null,
);

// --------------------------------------------------------------- validation
eq("archive reason required", archiveReasonError("  "), ADMIN_MESSAGES.reasonRequired);
eq("archive reason accepted", archiveReasonError("تکراری"), null);

const users = [
  { _id: "a", level: "Manager", is_active: true },
  { _id: "b", level: "Ghost", is_active: true },
  { _id: "c", level: "Patrol", is_active: true },
];
eq(
  "user name required",
  userEditError({ users, editingId: "a", next: { first_name: "", level: "Manager", is_active: true } }),
  ADMIN_MESSAGES.userName,
);
eq(
  "user role validated",
  userEditError({ users, editingId: "a", next: { first_name: "ع", level: "Patrol", is_active: true } }),
  ADMIN_MESSAGES.userRole,
);
eq(
  "last active user per role is protected",
  userEditError({ users, editingId: "a", next: { first_name: "ع", level: "Manager", is_active: false } }),
  ADMIN_MESSAGES.userLastActive,
);
eq(
  "role change cannot empty the old role",
  userEditError({
    users: [
      { _id: "a", level: "Manager", is_active: true },
      { _id: "b", level: "Ghost", is_active: true },
    ],
    editingId: "a",
    next: { first_name: "ع", level: "Ghost", is_active: true },
  }),
  ADMIN_MESSAGES.userLastActive,
);
eq(
  "second active user allows deactivation",
  userEditError({
    users: [
      { _id: "a", level: "Manager", is_active: true },
      { _id: "d", level: "Manager", is_active: true },
    ],
    editingId: "a",
    next: { first_name: "ع", level: "Manager", is_active: false },
  }),
  null,
);

const items = [
  { _id: "1", label: "رگباری" },
  { _id: "2", label: "دوربرگردان" },
];
eq("list label required", listItemError({ items, label: " " }), ADMIN_MESSAGES.listLabel);
eq("list label normalised unique", listItemError({ items, label: " رگباري " }), ADMIN_MESSAGES.listDuplicate);
eq("list label edit keeps own value", listItemError({ items, editingId: "1", label: "رگباری" }), null);

// ------------------------------------------------------------- audit events
const events = [
  {
    id: "e1",
    action: "حذف منطقی گزارش",
    user: "مدیر ارشد",
    at: "2026-12-20T20:00:00.000Z",
    note: "گزارش تکراری است",
    reportNumber: "21-20262256019",
    changes: [{ path: "hidden", before: "فعال", after: "بایگانی‌شده" }],
  },
  {
    id: "e2",
    action: "تنظیم شماره‌گذاری",
    user: "مدیر ارشد",
    at: "2026-12-20T21:00:00.000Z",
    settings: true,
    entityType: "settings",
    entityId: "numbering",
    changes: [
      { path: "پیشوند تصادف با آسیب", before: "۲۲", after: "۲۳" },
      { path: "شماره ترتیبی بعدی", before: "۱۹", after: "۲۴" },
    ],
  },
  {
    id: "e3",
    action: "یادداشت ممیزی",
    user: "کاربر دیگر",
    at: "2026-12-19T10:00:00.000Z",
    note: "شروع بررسی",
    annotation: "نیاز به پیگیری",
  },
];

eq("Tehran civil day before midnight", tehranCivilDay(events[0].at), "2026-12-20");
eq("Tehran civil day after midnight", tehranCivilDay(events[1].at), "2026-12-21");
eq(
  "query matches normalised text",
  matchingAdminAudit(events, { query: "بايگاني" }).map((e) => e.id),
  ["e1"],
);
eq(
  "query matches annotation and change values",
  matchingAdminAudit(events, { query: "نیاز به" }).map((e) => e.id),
  ["e3"],
);
eq(
  "action filter is exact",
  matchingAdminAudit(events, { action: "تنظیم شماره‌گذاری" }).map((e) => e.id),
  ["e2"],
);
eq(
  "all sentinel means no filter",
  matchingAdminAudit(events, { action: "all", user: "all" }).map((e) => e.id),
  ["e1", "e2", "e3"],
);
eq(
  "user filter is exact",
  matchingAdminAudit(events, { user: "کاربر دیگر" }).map((e) => e.id),
  ["e3"],
);
eq(
  "from date is an inclusive Tehran day",
  matchingAdminAudit(events, { dateFrom: "1405/09/30" }).map((e) => e.id),
  ["e2"],
);
eq(
  "to date is an inclusive Tehran day",
  matchingAdminAudit(events, { dateTo: "1405/09/29" }).map((e) => e.id),
  ["e1", "e3"],
);
eq(
  "invalid date ignored by matching",
  matchingAdminAudit(events, { dateFrom: "bad" }).length,
  3,
);
eq("invalid date warning", auditDateWarning({ dateFrom: "1405/13/40" }), ADMIN_AUDIT_DATE_ERROR);
eq(
  "inverted range warning",
  auditDateWarning({ dateFrom: "1405/09/30", dateTo: "1405/09/29" }),
  ADMIN_AUDIT_RANGE_ERROR,
);
eq(
  "valid range has no warning",
  auditDateWarning({ dateFrom: "1405/09/29", dateTo: "1405/09/30" }),
  null,
);
eq("audit actions distinct and sorted", adminAuditActions(events), [
  "تنظیم شماره‌گذاری",
  "حذف منطقی گزارش",
  "یادداشت ممیزی",
]);
eq("audit users distinct and sorted", adminAuditUsers(events).length, 2);

const many = Array.from({ length: 13 }, (_, index) => ({
  id: `m${index}`,
  action: "عملیات",
  user: "کاربر",
  at: "2026-12-20T10:00:00.000Z",
}));
eq("pagination first page", paginateAdminAudit(many, 1).rows.length, 12);
eq("pagination page count", paginateAdminAudit(many, 1).pageCount, 2);
eq("pagination second page", paginateAdminAudit(many, 2).rows.length, 1);
eq("pagination clamps high page", paginateAdminAudit(many, 99).page, 2);
eq("pagination of empty list", paginateAdminAudit([], 3), {
  rows: [],
  page: 1,
  pageCount: 1,
  total: 0,
});

const csvRows = adminAuditCsvRows(events);
eq("csv rows one per change", csvRows.length, 4);
eq("csv row with changes has nine cells", csvRows[0].length, 9);
eq("csv row without changes has six cells", csvRows[3].length, 6);
eq("settings csv falls back to the system label", csvRows[1][0], "مدیریت سامانه");
eq("report csv carries the report number", csvRows[0][0], "21-20262256019");

const formulaEvent = {
  id: "f1",
  action: "عملیات",
  user: "کاربر",
  at: "2026-12-20T10:00:00.000Z",
  note: '=SUM("a")',
  reportNumber: "+1",
};
const csvText = adminAuditCsvText([formulaEvent]);
eq("csv starts with BOM", csvText.charCodeAt(0), 0xfeff);
eq("csv uses CRLF", csvText.includes("\r\n"), true);
eq("csv header row is quoted", csvText.slice(1).split("\r\n")[0].startsWith('"شماره گزارش","زمان"'), true);
eq("csv formula guard prefixes apostrophe", csvText.includes('"\'+1"'), true);
eq("csv quotes are doubled", csvText.includes('"\'=SUM(""a"")"'), true);

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`review-admin: ${pass} assertions passed`);
