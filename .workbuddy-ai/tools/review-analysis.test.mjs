import assert from "node:assert/strict";
import fs from "node:fs";

import {
  ANALYSIS_AXIS_LABELS,
  ANALYSIS_CARGO_TYPES,
  ANALYSIS_CHART_LABELS,
  ANALYSIS_CHOICES,
  ANALYSIS_COLLISIONS,
  ANALYSIS_DAYS,
  ANALYSIS_DEFAULTS,
  ANALYSIS_DESCRIPTIONS,
  ANALYSIS_HOLIDAY_ERROR,
  ANALYSIS_KEYS,
  ANALYSIS_LIGHT,
  ANALYSIS_MONTHS,
  ANALYSIS_REFRESH_MESSAGE,
  ANALYSIS_SEVERITY,
  ANALYSIS_TABS,
  ANALYSIS_VEHICLE_TYPES,
  ANALYSIS_WEATHER,
  analysisCsvFilename,
  analysisFilterChips,
  analysisHolidayText,
  analysisMemory,
  axisForChart,
  buildAnalysisCsv,
  chartsForAxis,
  emptyAnalysisModel,
  normalizeAnalysisFilters,
  parseAnalysisHolidays,
  toAnalysisRequest,
  toPersianDigits,
  validateAnalysisFilters,
} from "./review-analysis.js";

let pass = 0;
const run = (label, fn) => {
  try {
    fn();
    pass++;
  } catch (error) {
    console.error(`FAIL: ${label}`);
    console.error(error.message);
    process.exitCode = 1;
  }
};

// --------------------------------------------------------------- constants
run("analysis keys, axes and tabs", () => {
  assert.deepEqual(ANALYSIS_KEYS, [
    "holiday",
    "hour",
    "collision",
    "severity",
    "count",
    "fatal",
    "night",
    "impact",
  ]);
  assert.deepEqual(ANALYSIS_AXIS_LABELS, {
    overview: "دید کلی",
    temporal: "مقایسه زمانی",
  });
  assert.equal(ANALYSIS_TABS.overview.length, 4);
  assert.equal(ANALYSIS_TABS.temporal.length, 4);
  assert.deepEqual(ANALYSIS_TABS.overview.map((tab) => tab.key), [
    "holiday",
    "hour",
    "collision",
    "severity",
  ]);
  assert.deepEqual(ANALYSIS_TABS.temporal.map((tab) => tab.key), [
    "count",
    "fatal",
    "night",
    "impact",
  ]);
  assert.equal(ANALYSIS_CHART_LABELS.fatal, "سهم تصادفات فوتی از شدید");
  assert.equal(
    ANALYSIS_DESCRIPTIONS.holiday,
    "مقایسه تعداد تصادفات ثبت‌شده در روزهای تعطیل و غیرتعطیل به تفکیک ماه شمسی",
  );
  assert.equal(
    ANALYSIS_DESCRIPTIONS.impact,
    "مقایسه زمانی انواع برخورد بر اساس همان فیلد مصوب نوع برخورد",
  );
  assert.equal(ANALYSIS_REFRESH_MESSAGE, "تحلیل بر اساس آخرین گزارش‌های موجود به‌روزرسانی شد.");
});

run("canonical lists and choices", () => {
  assert.equal(ANALYSIS_COLLISIONS.length, 20);
  assert.equal(ANALYSIS_COLLISIONS[0], "برخورد وسیله نقلیه با یک وسیله نقلیه");
  assert.equal(ANALYSIS_COLLISIONS[19], "نامشخص");
  assert.equal(ANALYSIS_VEHICLE_TYPES.length, 11);
  assert.ok(ANALYSIS_VEHICLE_TYPES.includes("موتورسیکلت"));
  assert.equal(ANALYSIS_CARGO_TYPES.length, 6);
  assert.equal(ANALYSIS_SEVERITY.length, 3);
  assert.equal(ANALYSIS_LIGHT.length, 5);
  assert.equal(ANALYSIS_WEATHER.length, 8);
  assert.equal(ANALYSIS_MONTHS.length, 12);
  assert.equal(ANALYSIS_DAYS.length, 7);
  assert.equal(ANALYSIS_DAYS[0], "شنبه");

  assert.deepEqual(
    ANALYSIS_CHOICES.map((choice) => choice.key),
    [
      "type",
      "status",
      "severity",
      "collision",
      "officerId",
      "travelDirection",
      "lighting",
      "weather",
      "vehicle",
      "cargo",
    ],
  );
  const byKey = Object.fromEntries(ANALYSIS_CHOICES.map((c) => [c.key, c]));
  assert.equal(byKey.type.label, "نوع گزارش");
  assert.equal(byKey.type.options[0].label, "تصادف با آسیب به تجهیزات راه");
  assert.equal(byKey.status.options[0].label, "تأییدشده در انتظار تکمیل");
  assert.equal(byKey.status.options[1].label, "تکمیل‌شده");
  assert.equal(byKey.collision.options.length, 20);
  assert.equal(byKey.officerId.options.length, 0);
  assert.deepEqual(byKey.travelDirection.options, [
    { value: "WEST", label: "اهواز به بندر امام" },
    { value: "EAST", label: "بندر امام به اهواز" },
  ]);
  assert.equal(byKey.vehicle.options.length, 11);
  assert.equal(byKey.cargo.options.length, 6);
});

run("analysis defaults", () => {
  assert.deepEqual(ANALYSIS_DEFAULTS, {
    axis: "overview",
    key: "holiday",
    filters: {},
    period: "month",
    impact: "all",
    holidays: [],
    holidayText: "",
    hidden: false,
  });
});

// ----------------------------------------------------------------- holidays
run("parseAnalysisHolidays splits, converts and dedupes", () => {
  assert.deepEqual(
    parseAnalysisHolidays("۱۴۰۵/۰۱/۰۱\n1405/01/01, 1405/01/02، 1405/01/03؛"),
    { dates: ["2026-03-21", "2026-03-22", "2026-03-23"], error: null },
  );
  assert.deepEqual(parseAnalysisHolidays(""), { dates: [], error: null });
  assert.deepEqual(parseAnalysisHolidays("   "), { dates: [], error: null });
  assert.deepEqual(parseAnalysisHolidays("1405/01/01\nbad"), {
    dates: [],
    error: ANALYSIS_HOLIDAY_ERROR,
  });
  assert.equal(analysisHolidayText(["2026-03-21"]), "1405/01/01");
  assert.equal(
    analysisHolidayText(["2026-03-21", "2026-03-22"]),
    "1405/01/01\n1405/01/02",
  );
});

// --------------------------------------------------------------- validation
run("validateAnalysisFilters", () => {
  assert.equal(
    validateAnalysisFilters({ dateFrom: "1405/13/01" }),
    "تاریخ نامعتبر است؛ تاریخ شمسی را با قالب سال/ماه/روز وارد کنید.",
  );
  assert.equal(
    validateAnalysisFilters({ sendTo: "not-a-date" }),
    "تاریخ نامعتبر است؛ تاریخ شمسی را با قالب سال/ماه/روز وارد کنید.",
  );
  assert.equal(
    validateAnalysisFilters({ dateFrom: "1405/02/10", dateTo: "1405/02/01" }),
    "تاریخ شروع نباید پس از تاریخ پایان باشد.",
  );
  assert.equal(
    validateAnalysisFilters({ sendFrom: "1405/02/10", sendTo: "1405/02/01" }),
    "تاریخ شروع نباید پس از تاریخ پایان باشد.",
  );
  assert.equal(
    validateAnalysisFilters({}, "1405/01/01\nbad"),
    ANALYSIS_HOLIDAY_ERROR,
  );
  assert.equal(
    validateAnalysisFilters({ dateFrom: "۱۴۰۵/۰۱/۰۱" }, ""),
    null,
  );
  assert.equal(validateAnalysisFilters({}, "1405/01/01"), null);
});

run("normalizeAnalysisFilters trims and normalises dates", () => {
  assert.deepEqual(
    normalizeAnalysisFilters({
      dateFrom: " ۱۴۰۵/۰۱/۰۱ ",
      dateTo: "1405/1/2",
      number: " ۱۲-ي ",
      severity: " جرحی ",
      status: "approved",
      type: "damage",
      travelDirection: "WEST",
      officerId: " ",
    }),
    {
      number: "۱۲-ي",
      dateFrom: "1405/01/01",
      dateTo: "1405/01/02",
      severity: "جرحی",
      status: "approved",
      type: "damage",
      travelDirection: "WEST",
    },
  );
  assert.deepEqual(normalizeAnalysisFilters({ number: "  " }), {});
});

// ------------------------------------------------------------------ request
run("toAnalysisRequest maps values and omits unset keys", () => {
  const request = toAnalysisRequest(
    {
      key: "impact",
      period: "year",
      impact: "واژگونی و سقوط",
      filters: {
        dateFrom: "1405/01/01",
        dateTo: "1405/01/02",
        sendFrom: "1405/02/01",
        number: " 12-ی ",
        severity: "جرحی",
        officerId: "507f1f77bcf86cd799439011",
        travelDirection: "EAST",
      },
      holidays: ["2026-03-21"],
    },
    "507f1f77bcf86cd799439012",
  );
  assert.deepEqual(request, {
    analysis: "impact",
    period: "year",
    impact: "واژگونی و سقوط",
    organizationId: "507f1f77bcf86cd799439012",
    dateFrom: "2026-03-21",
    dateTo: "2026-03-22",
    sendFrom: "2026-04-21",
    number: "12-ی",
    severity: "جرحی",
    officerIds: ["507f1f77bcf86cd799439011"],
    travelDirection: "EAST",
    holidays: ["2026-03-21"],
  });

  const minimal = toAnalysisRequest({
    key: "holiday",
    period: "month",
    impact: "all",
    filters: {},
    holidays: [],
  });
  assert.deepEqual(minimal, {
    analysis: "holiday",
    period: "month",
    impact: "all",
  });
  assert.ok(!("organizationId" in minimal));
  assert.ok(!("holidays" in minimal));
  assert.ok(!("dateFrom" in minimal));
});

// -------------------------------------------------------------------- chips
run("analysisFilterChips orders and labels", () => {
  assert.deepEqual(analysisFilterChips({}), []);
  const chips = analysisFilterChips(
    {
      dateFrom: "1405/01/01",
      dateTo: "1405/01/15",
      sendFrom: "1405/02/01",
      number: "12-ی",
      type: "damage",
      status: "completed",
      severity: "جرحی",
      collision: "واژگونی و سقوط",
      officerId: "u1",
      travelDirection: "WEST",
      lighting: "شب با روشنایی",
      weather: "مه‌آلود",
      vehicle: "وانت بار",
      cargo: "مواد خطرناک",
    },
    { u1: "علی رضایی" },
  );
  assert.deepEqual(chips, [
    "وقوع: ۱۴۰۵/۰۱/۰۱ تا ۱۴۰۵/۰۱/۱۵",
    "ارسال: ۱۴۰۵/۰۲/۰۱ تا انتها",
    "شماره گزارش: ۱۲-ی",
    "نوع گزارش: تصادف با آسیب به تجهیزات راه",
    "وضعیت بررسی: تکمیل‌شده",
    "شدت تصادف: جرحی",
    "نوع برخورد: واژگونی و سقوط",
    "مأمور گشت: علی رضایی",
    "جهت حرکت: اهواز به بندر امام",
    "وضعیت روشنایی: شب با روشنایی",
    "وضعیت آب‌وهوا: مه‌آلود",
    "نوع وسیله نقلیه: وانت بار",
    "نوع بار: مواد خطرناک",
  ]);
  assert.deepEqual(
    analysisFilterChips({ officerId: "u2" }),
    ["مأمور گشت: u2"],
  );
  assert.deepEqual(analysisFilterChips({ dateTo: "1405/01/15" }), [
    "وقوع: ابتدا تا ۱۴۰۵/۰۱/۱۵",
  ]);
});

// ---------------------------------------------------------------------- CSV
run("buildAnalysisCsv follows the export protocol", () => {
  const csv = buildAnalysisCsv({
    table: {
      headers: ["عنوان", "تعداد"],
      rows: [
        ["=1+1", "5"],
        ['say "hi"', "—"],
        ["+plus", "-minus"],
        ["@at", "\ttab"],
      ],
    },
  });
  assert.ok(csv.startsWith("\uFEFF"));
  const lines = csv.slice(1).split("\r\n");
  assert.equal(lines.length, 5);
  assert.equal(lines[0], '"عنوان","تعداد"');
  assert.equal(lines[1], '"\'=1+1","5"');
  assert.equal(lines[2], '"say ""hi""","—"');
  assert.equal(lines[3], '"\'+plus","\'-minus"');
  assert.equal(lines[4], '"\'@at","\'\ttab"');
  assert.equal(analysisCsvFilename("fatal"), "Nejat_Analysis_fatal.csv");
});

// -------------------------------------------------------------- axis helpers
run("axisForChart and emptyAnalysisModel", () => {
  assert.equal(axisForChart("fatal"), "temporal");
  assert.equal(axisForChart("count"), "temporal");
  assert.equal(axisForChart("night"), "temporal");
  assert.equal(axisForChart("impact"), "temporal");
  assert.equal(axisForChart("hour"), "overview");
  assert.equal(axisForChart("holiday"), "overview");
  assert.equal(chartsForAxis("temporal").length, 4);
  assert.deepEqual(emptyAnalysisModel("night"), {
    analysis: "night",
    total: 0,
    empty: true,
    kpis: [],
    table: { headers: [], rows: [] },
    chart: { kind: "bar", categories: [], series: [] },
    periods: 0,
  });
});

// ------------------------------------------------------------------- memory
run("analysisMemory is session module state, not storage", () => {
  assert.equal(analysisMemory.state, null);
  const saved = { ...ANALYSIS_DEFAULTS, key: "fatal", axis: "temporal" };
  analysisMemory.save(saved);
  assert.deepEqual(analysisMemory.state, saved);
  const source = fs.readFileSync("./review-analysis.js", "utf-8");
  assert.ok(!source.includes("localStorage"));
  assert.ok(!source.includes("sessionStorage"));
  assert.ok(!source.includes("document.cookie"));
});

run("toPersianDigits converts Latin digits", () => {
  assert.equal(toPersianDigits("1405/01-2"), "۱۴۰۵/۰۱-۲");
  assert.equal(toPersianDigits(42), "۴۲");
});

if (process.exitCode) {
  console.error(`\nFAILED (${pass} passed)`);
} else {
  console.log(`ok | ${pass} passed`);
}
