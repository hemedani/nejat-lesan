import assert from "node:assert/strict";

import {
  LETTER_ALL_FIELDS,
  LETTER_AMOUNT_ERROR,
  LETTER_BANK_ACCOUNTS,
  LETTER_COLUMN_TITLES,
  LETTER_COMPANY_IDENTITY,
  LETTER_DATE_ERROR,
  LETTER_DEFAULT_BANK,
  LETTER_DRAFT_PREFIX,
  LETTER_FIELD_GROUPS,
  LETTER_FONT_MISSING_MESSAGE,
  LETTER_MAX_YEAR,
  LETTER_MIN_YEAR,
  LETTER_NOTICES,
  LETTER_PERSIAN_MONTHS,
  LETTER_PERSIAN_WEEKDAYS,
  LETTER_PHONE_ERROR,
  LETTER_QUANTITY_ERROR,
  LETTER_ROW_FIELDS,
  LETTER_ROW_REVIEW_WARNING,
  canonicalLetterQuantity,
  letterAssess,
  letterAutoSummary,
  letterCanOpen,
  letterCurrencyDigits,
  letterDateParts,
  letterDateString,
  letterDisplayValue,
  letterDraftDirty,
  letterDraftKey,
  letterDraftRecord,
  letterDocxBytes,
  letterDocxFilename,
  letterDocxFiles,
  letterFieldProblem,
  letterIssuedForDraft,
  letterItems,
  letterMakeRow,
  letterMarkup,
  letterMetadata,
  letterModel,
  letterMonthLength,
  letterMonthStartWeekday,
  letterNeedsReview,
  letterNewDraft,
  letterRowProblem,
  letterShiftMonth,
  letterSourceIncomplete,
  letterSourceInfo,
  letterStamp,
  letterStorageTime,
  letterToday,
  letterValidationMessage,
  mergeLetterSources,
  migrateLetterFields,
  normalizeLetterIds,
  normalizeLetterQuantity,
  positiveLetterAmount,
  readLetterDraft,
  sameLetterDraft,
  showLetterMoney,
  showLetterQuantity,
  storedZipBytes,
  supportedLetterRecord,
  toLatinDigits,
  toPersianDigits,
  validLetterDate,
  validLetterQuantity,
  writeLetterDraft,
} from "./review-letter.js";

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

const accidentReport = (over = {}) => ({
  _id: "64b000000000000000000001",
  report_id: "22-001",
  review_status: "approved",
  occurred_at: "2026-12-24T10:00:00.000Z",
  travel_direction: "اهواز به بندر امام",
  kilometer: 12,
  meter: 300,
  road: { name: "آزادراه اهواز – بندر امام" },
  police_present: true,
  seri: 12,
  serial: 345,
  incident_payload: { description: "برخورد وسیله با گاردریل." },
  attachments: [
    { name: "عکس ۱.jpg" },
    { name: "عکس ۱.jpg" },
    { name: "گزارش.pdf" },
  ],
  facility_damage_dtos: [
    {
      asset_group: { name: "گاردریل" },
      damage_type: "خمیدگی",
      quantity: 2,
      unit: "عدد",
    },
    {
      asset_group: { name: "تابلو" },
      damage_type: "شکستگی",
      quantity: 0,
      unit: "عدد",
    },
  ],
  equipment_damages: [{ _id: "eq1", name: "گاردریل" }],
  ...over,
});

const secondReport = accidentReport({
  _id: "64b000000000000000000002",
  report_id: "22-002",
  occurred_at: "2026-12-25T06:15:00.000Z",
  travel_direction: "بندر امام به اهواز",
  kilometer: 18,
  meter: undefined,
  seri: undefined,
  serial: 900,
  incident_payload: { description: "شکستن تابلو" },
  attachments: [{ name: "گزارش.pdf" }, { name: "تابلو.jpg" }],
  facility_damage_dtos: [
    {
      asset_group: { name: "تابلو" },
      damage_type: "شکستگی",
      quantity: 1.5,
      unit: "متر",
    },
  ],
  equipment_damages: [],
});

const incidentReport = {
  _id: "64b000000000000000000003",
  report_id: "32-010",
  review_status: "completed",
  form_title: "گزارش خرابی راه",
  occurred_at: "2026-12-24T10:00:00.000Z",
  description: "خرابی آسفالت",
  needs_repair: true,
  equipment_damages: [{ _id: "eq2", name: "روکش آسفالت" }],
};

// --------------------------------------------------------------- constants
run("letter constants match the spec", () => {
  assert.equal(LETTER_MIN_YEAR, 1200);
  assert.equal(LETTER_MAX_YEAR, 1600);
  assert.equal(LETTER_DRAFT_PREFIX, "nejat.insurance-letter.v1:");
  assert.deepEqual(LETTER_COLUMN_TITLES, [
    "ردیف",
    "شرح خسارت یا هزینه",
    "واحد",
    "مقدار",
    "مبلغ (ریال)",
  ]);
  assert.deepEqual(Object.keys(LETTER_ROW_FIELDS), [
    "description",
    "unit",
    "quantity",
    "amount",
  ]);
  assert.deepEqual(
    LETTER_FIELD_GROUPS.map((group) => group.title),
    ["مخاطب و ثبت نامه", "واقعه و مستندات", "اطلاعات شرکت و امضا"],
  );
  assert.equal(LETTER_ALL_FIELDS.length, 15);
  assert.deepEqual(
    LETTER_ALL_FIELDS.map((field) => field.key),
    [
      "insurer",
      "branch",
      "letterNumber",
      "issueDate",
      "basis",
      "evidence",
      "event",
      "location",
      "damageSummary",
      "attachments",
      "bank",
      "representative",
      "phone",
      "signer",
      "signerRole",
    ],
  );
  assert.equal(LETTER_PERSIAN_MONTHS.length, 12);
  assert.equal(LETTER_PERSIAN_WEEKDAYS.length, 7);
  assert.equal(LETTER_PERSIAN_WEEKDAYS[0], "شنبه");
  assert.equal(LETTER_DEFAULT_BANK, "maskan");
  assert.deepEqual(LETTER_BANK_ACCOUNTS.maskan, {
    name: "بانک مسکن",
    branch: "سعادت‌آباد تهران",
    iban: "IR540140040000420220285142",
    holder:
      "شرکت احداث، نگهداری و بهره‌برداری از آزادراه اهواز – بندر امام (ره)",
  });
  assert.deepEqual(LETTER_BANK_ACCOUNTS.mehr, {
    name: "بانک مهر ایران",
    branch: "سعادت‌آباد تهران",
    iban: "IR800600000000300375243877",
    holder:
      "شرکت احداث، نگهداری و بهره‌برداری از آزادراه اهواز – بندر امام (ره)",
  });
  assert.equal(LETTER_COMPANY_IDENTITY.nationalId, "10102356572");
  assert.equal(LETTER_COMPANY_IDENTITY.economicId, "411195566496");
  assert.equal(LETTER_AMOUNT_ERROR, "مبلغ باید عدد صحیح مثبت باشد. برای نمونه ۱۲۳٬۵۰۰.");
  assert.equal(LETTER_QUANTITY_ERROR, "مقدار باید عدد اعشاری یا صحیحِ مثبت باشد.");
  assert.equal(LETTER_ROW_REVIEW_WARNING, "مقدار تغییر کرده است. مبلغ را بازبینی کنید.");
  assert.ok(LETTER_FONT_MISSING_MESSAGE.includes("B Nazanin"));
  assert.ok(LETTER_NOTICES.unsupported.includes("قابل بازیابی نبود"));
  assert.ok(LETTER_NOTICES.conflict.includes("پنجره دیگری"));
});

// ------------------------------------------------------------- text & number
run("digit helpers normalize both numeral systems", () => {
  assert.equal(toLatinDigits("۱۲۳/۴۵۶ ٧٨٩"), "123/456 789");
  assert.equal(toPersianDigits("1405/10-2"), "۱۴۰۵/۱۰-۲");
  assert.equal(toPersianDigits(42), "۴۲");
});

run("currency digits accept grouped and plain input", () => {
  assert.equal(letterCurrencyDigits("۱۲۳٬۵۰۰"), "123500");
  assert.equal(letterCurrencyDigits("123,500"), "123500");
  assert.equal(letterCurrencyDigits("123500"), "123500");
  assert.equal(letterCurrencyDigits("12,34"), null);
  assert.equal(letterCurrencyDigits("1,234,56"), null);
  assert.equal(letterCurrencyDigits("۱۲۳٬۵۰۰ ریال"), null);
});

run("quantity and money rules", () => {
  assert.equal(normalizeLetterQuantity(" ۲٫۵۰ "), "2.50");
  assert.equal(validLetterQuantity("2.5"), true);
  assert.equal(validLetterQuantity(".5"), true);
  assert.equal(validLetterQuantity("2."), false);
  assert.equal(validLetterQuantity("0"), false);
  assert.equal(validLetterQuantity("0.0"), false);
  assert.equal(validLetterQuantity("2"), true);
  assert.equal(canonicalLetterQuantity("02.50"), "2.5");
  assert.equal(canonicalLetterQuantity("002"), "2");
  assert.equal(showLetterQuantity("2.5"), "۲٫۵");
  assert.equal(showLetterMoney("123500"), "۱۲۳٬۵۰۰");
  assert.equal(showLetterMoney(""), "");
  assert.equal(positiveLetterAmount("0"), false);
  assert.equal(positiveLetterAmount("123"), true);
  assert.equal(positiveLetterAmount("1.5"), false);
  assert.equal(positiveLetterAmount("0123"), false);
});

// ------------------------------------------------------------------ calendar
run("Jalali letter dates respect bounds, month length and leap year", () => {
  assert.equal(validLetterDate("۱۴۰۳/۱۲/۳۰"), "1403/12/30");
  assert.equal(validLetterDate("1404/12/30"), "");
  assert.equal(validLetterDate("1405/12/30"), "");
  assert.equal(validLetterDate("1405/07/30"), "1405/07/30");
  assert.equal(validLetterDate("1405/07/31"), "");
  assert.equal(validLetterDate("1405/06/31"), "1405/06/31");
  assert.equal(validLetterDate("1405-1-5"), "1405/01/05");
  assert.equal(validLetterDate("1199/01/01"), "");
  assert.equal(validLetterDate("1600/12/29"), "1600/12/29");
  assert.equal(validLetterDate("1601/01/01"), "");
  assert.equal(validLetterDate("bad"), "");
  assert.equal(letterDateString(1405, 1, 5), "1405/01/05");
  assert.equal(letterMonthLength(1403, 12), 30);
  assert.equal(letterMonthLength(1404, 12), 29);
  assert.equal(letterMonthLength(1405, 1), 31);
  assert.equal(letterMonthLength(1405, 7), 30);
  assert.deepEqual(letterDateParts("۱۴۰۵/۱۰/۰۳"), {
    year: 1405,
    month: 10,
    day: 3,
  });
  assert.equal(letterDateParts("1404/12/30"), null);
});

run("calendar weekday, today and month navigation", () => {
  // 1405/10/01 = 2026-12-22, a Tuesday → Saturday-based index 3.
  assert.equal(letterMonthStartWeekday(1405, 10), 3);
  assert.equal(letterToday(new Date("2026-12-24T10:00:00.000Z")), "1405/10/03");
  assert.equal(letterToday(new Date("2026-12-24T21:00:00.000Z")), "1405/10/04");
  assert.deepEqual(letterShiftMonth(1405, 12, 1), { year: 1406, month: 1 });
  assert.deepEqual(letterShiftMonth(1405, 1, -1), { year: 1404, month: 12 });
  assert.equal(letterShiftMonth(1200, 1, -1), null);
  assert.equal(letterShiftMonth(1600, 12, 1), null);
});

run("Tehran stamp and storage time", () => {
  assert.equal(
    letterStamp("2026-12-24T10:00:00.000Z"),
    "در تاریخ ۱۴۰۵/۱۰/۰۳، ساعت ۱۳:۳۰",
  );
  assert.equal(letterStamp(""), "");
  assert.equal(letterStamp("not a date"), "");
  assert.equal(letterStorageTime("2026-12-24T10:00:00.000Z"), "۱۳:۳۰");
});

// ------------------------------------------------------------- eligibility
run("accident eligibility requires extractable damage items", () => {
  const report = accidentReport();
  assert.equal(letterCanOpen(report, "accident"), true);
  assert.equal(letterCanOpen({ ...report, review_status: "completed" }, "accident"), true);
  assert.equal(letterCanOpen({ ...report, review_status: "under_review" }, "accident"), false);
  assert.equal(letterCanOpen(null, "accident"), false);

  const items = letterItems(report, "accident");
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], {
    sourceId: "damage-0",
    description: "گاردریل — خمیدگی",
    unit: "عدد",
    quantity: "2",
  });

  const decimal = accidentReport({
    facility_damage_dtos: [
      {
        asset_group: { name: "تابلو" },
        damage_type: "شکستگی",
        quantity: 1.5,
        unit: "متر",
      },
    ],
  });
  assert.equal(letterItems(decimal, "accident")[0].quantity, "1.5");

  const emptyArray = accidentReport({
    facility_damage_dtos: [],
    equipment_damages: [{ _id: "eq1", name: "گاردریل" }],
    incident_payload: { description: "x", needs_repair: true },
  });
  assert.equal(
    letterCanOpen(emptyArray, "accident"),
    false,
    "an empty damages array must not fall back to legacy equipment refs",
  );
  assert.deepEqual(letterItems(emptyArray, "accident"), []);
});

run("legacy accident and incident report eligibility", () => {
  const legacy = accidentReport({
    facility_damage_dtos: undefined,
    equipment_damages: [{ _id: "eq9", name: "گاردریل" }],
    police_present: false,
    seri: undefined,
    serial: undefined,
  });
  assert.equal(letterCanOpen(legacy, "accident"), true);
  assert.deepEqual(letterItems(legacy, "accident"), [
    {
      sourceId: "equipment-eq9",
      description: "گاردریل",
      unit: "",
      quantity: "",
    },
  ]);
  const legacyInfo = letterSourceInfo(legacy, "accident");
  assert.equal(letterSourceIncomplete(legacyInfo), true);
  assert.equal(legacyInfo.evidence, "عکس ۱.jpg؛ گزارش.pdf");

  const damageType = accidentReport({
    facility_damage_dtos: undefined,
    equipment_damages: [],
    incident_type: "road_breakdown",
  });
  assert.equal(letterCanOpen(damageType, "accident"), true);
  assert.deepEqual(letterItems(damageType, "accident"), []);

  const needsRepair = accidentReport({
    facility_damage_dtos: undefined,
    equipment_damages: [],
    incident_payload: { description: "x", needs_repair: true },
  });
  assert.equal(letterCanOpen(needsRepair, "accident"), true);

  assert.equal(letterCanOpen(incidentReport, "incident_report"), true);
  assert.deepEqual(letterItems(incidentReport, "incident_report"), [
    {
      sourceId: "equipment-eq2",
      description: "روکش آسفالت",
      unit: "",
      quantity: "",
    },
  ]);
  const plainIncident = {
    _id: "64b000000000000000000004",
    report_id: "32-011",
    review_status: "approved",
    form_title: "گزارش",
    description: "توضیح",
  };
  assert.equal(letterCanOpen(plainIncident, "incident_report"), false);
  assert.equal(letterSourceIncomplete(letterSourceInfo(accidentReport(), "accident")), false);
  assert.equal(letterSourceIncomplete({ ...letterSourceInfo(accidentReport(), "accident"), items: [] }), true);
});

run("form-answer damages make an accident letter-eligible", () => {
  const formDamages = accidentReport({
    facility_damage_dtos: undefined,
    equipment_damages: [],
    form_answers: {
      hasDamage: "بله",
      damages: [
        {
          damage_type: "گاردریل",
          damage_description: "گاردریل به طور کامل از بین رفته است",
          damage_photos: ["file-1"],
        },
        { damage_description: "تابلو شکسته" },
        { damage_type: "  " },
      ],
    },
  });
  assert.equal(letterCanOpen(formDamages, "accident"), true);
  assert.deepEqual(letterItems(formDamages, "accident"), [
    {
      sourceId: "form-damage-0",
      description: "گاردریل",
      unit: "",
      quantity: "",
    },
    {
      sourceId: "form-damage-1",
      description: "تابلو شکسته",
      unit: "",
      quantity: "",
    },
  ]);
  const info = letterSourceInfo(formDamages, "accident");
  assert.equal(letterSourceIncomplete(info), true);
  assert.equal(info.equipmentName, "گاردریل، تابلو شکسته");

  const emptyFormDamages = accidentReport({
    facility_damage_dtos: undefined,
    equipment_damages: [],
    form_answers: { disputes: "بله", damages: [] },
  });
  assert.equal(letterCanOpen(emptyFormDamages, "accident"), false);
  assert.deepEqual(letterItems(emptyFormDamages, "accident"), []);

  const typedEmpty = accidentReport({
    facility_damage_dtos: [],
    equipment_damages: [],
    form_answers: {
      damages: [{ damage_type: "گاردریل" }],
    },
  });
  assert.equal(letterCanOpen(typedEmpty, "accident"), false);
  assert.deepEqual(letterItems(typedEmpty, "accident"), []);
});

// --------------------------------------------------------------- source info
run("single-source info extracts saved report fields", () => {
  const info = letterSourceInfo(accidentReport(), "accident");
  assert.equal(info.reportNumber, "22-001");
  assert.equal(info.type, "تصادف");
  assert.equal(info.cause, "گاردریل");
  assert.equal(info.occurredAt, "2026-12-24T10:00:00.000Z");
  assert.equal(info.stamp, "در تاریخ ۱۴۰۵/۱۰/۰۳، ساعت ۱۳:۳۰");
  assert.equal(
    info.place,
    "باند اهواز به بندر امام، کیلومتر ۱۲، متر ۳۰۰، آزادراه اهواز – بندر امام",
  );
  assert.equal(info.equipmentName, "گاردریل، تابلو");
  assert.equal(
    info.event,
    "برخورد وسیله با گاردریل (در تاریخ ۱۴۰۵/۱۰/۰۳، ساعت ۱۳:۳۰)",
  );
  assert.equal(
    info.evidence,
    "کروکی پلیس، سری ۱۲، سریال ۳۴۵؛ عکس ۱.jpg؛ گزارش.pdf",
  );
  assert.equal(info.attachments, "عکس ۱.jpg\nگزارش.pdf");
  assert.equal(info.items.length, 1);

  const incidentInfo = letterSourceInfo(incidentReport, "incident_report");
  assert.equal(incidentInfo.type, "گزارش خرابی راه");
  assert.equal(incidentInfo.reportNumber, "32-010");
  assert.equal(incidentInfo.event, "خرابی آسفالت (در تاریخ ۱۴۰۵/۱۰/۰۳، ساعت ۱۳:۳۰)");
});

run("sketch reference needs police presence plus series or serial", () => {
  const noPolice = letterSourceInfo(
    accidentReport({ police_present: false }),
    "accident",
  );
  assert.equal(noPolice.evidence, "عکس ۱.jpg؛ گزارش.pdf");

  const serialOnly = letterSourceInfo(
    accidentReport({ seri: undefined }),
    "accident",
  );
  assert.ok(serialOnly.evidence.startsWith("کروکی پلیس، سریال ۳۴۵؛"));

  const neither = letterSourceInfo(
    accidentReport({ seri: undefined, serial: undefined }),
    "accident",
  );
  assert.equal(neither.evidence, "عکس ۱.jpg؛ گزارش.pdf");
});

run("multi-source merge dedupes documents and composites row ids", () => {
  const first = letterSourceInfo(accidentReport(), "accident");
  const second = letterSourceInfo(secondReport, "accident");
  const merged = mergeLetterSources([first, second]);
  assert.equal(merged.reportNumber, "22-001 / 22-002");
  assert.equal(merged.type, "تصادف");
  assert.equal(merged.cause, "گاردریل");
  assert.equal(merged.occurredAt, "");
  assert.equal(
    merged.place,
    "باند اهواز به بندر امام، کیلومتر ۱۲، متر ۳۰۰، آزادراه اهواز – بندر امام؛ باند بندر امام به اهواز، کیلومتر ۱۸، آزادراه اهواز – بندر امام",
  );
  assert.equal(merged.equipmentName, "گاردریل، تابلو");
  assert.equal(
    merged.event,
    "۲۲-۰۰۱ — برخورد وسیله با گاردریل (در تاریخ ۱۴۰۵/۱۰/۰۳، ساعت ۱۳:۳۰)؛ ۲۲-۰۰۲ — شکستن تابلو (در تاریخ ۱۴۰۵/۱۰/۰۴، ساعت ۰۹:۴۵)",
  );
  assert.equal(
    merged.evidence,
    "کروکی پلیس، سری ۱۲، سریال ۳۴۵؛ عکس ۱.jpg؛ گزارش.pdf؛ کروکی پلیس، سریال ۹۰۰؛ تابلو.jpg",
  );
  assert.equal(merged.attachments, "عکس ۱.jpg\nگزارش.pdf\nتابلو.jpg");
  assert.deepEqual(
    merged.items.map((item) => [item.sourceId, item.description, item.quantity]),
    [
      ["22-001:damage-0", "گاردریل — خمیدگی", "2"],
      ["22-002:damage-0", "تابلو — شکستگی", "1.5"],
    ],
  );
  assert.equal(mergeLetterSources([first]).reportNumber, "22-001");
  assert.equal(mergeLetterSources([]).items.length, 0);
});

// --------------------------------------------------------------- draft & assess
run("new draft uses today's Iran date, default bank and report rows", () => {
  const info = letterSourceInfo(accidentReport(), "accident");
  const draft = letterNewDraft(
    "64b000000000000000000001",
    info,
    new Date("2026-12-24T10:00:00.000Z"),
  );
  assert.equal(draft.reportId, "64b000000000000000000001");
  assert.equal(draft.fields.bank, "maskan");
  assert.equal(draft.fields.issueDate, "1405/10/03");
  assert.equal(draft.fields.damageSummary, null);
  assert.equal(draft.fields.signerRole, "مدیرعامل");
  assert.equal(draft.fields.location, info.place);
  assert.equal(draft.fields.event, info.event);
  assert.equal(draft.fields.evidence, info.evidence);
  assert.equal(draft.fields.attachments, info.attachments);
  assert.equal(draft.rows.length, 1);
  assert.equal(draft.rows[0].fromReport, true);
  assert.equal(draft.rows[0].sourceId, "damage-0");
  assert.equal(draft.rows[0].quantity, "2");
  assert.equal(draft.rows[0].amount, "");
  assert.equal(draft.rows[0].pricedQuantity, "");
  assert.match(draft.rows[0].id, /^[\w-]+$/);
  assert.equal(letterAutoSummary(info, draft.rows), "گاردریل — خمیدگی");
  assert.equal(letterAutoSummary(info, []), "گاردریل، تابلو");
  const manual = letterMakeRow();
  assert.equal(manual.fromReport, false);
  assert.equal(manual.amount, "");
});

run("field and row validation", () => {
  const fieldOf = (key) => LETTER_ALL_FIELDS.find((field) => field.key === key);
  assert.equal(
    letterFieldProblem(fieldOf("insurer"), "  "),
    "نام شرکت بیمه را وارد کنید.",
  );
  assert.equal(letterFieldProblem(fieldOf("issueDate"), "1404/12/30"), LETTER_DATE_ERROR);
  assert.equal(letterFieldProblem(fieldOf("issueDate"), "1405/10/03"), "");
  assert.equal(letterFieldProblem(fieldOf("bank"), "other"), "بانک مقصد را انتخاب کنید.");
  assert.equal(letterFieldProblem(fieldOf("bank"), "maskan"), "");
  assert.equal(letterFieldProblem(fieldOf("phone"), "12"), LETTER_PHONE_ERROR);
  assert.equal(letterFieldProblem(fieldOf("phone"), "+98 912 345 6789"), "");
  assert.equal(letterFieldProblem(fieldOf("branch"), ""), "");

  const row = {
    ...letterMakeRow(),
    description: "خسارت",
    unit: "عدد",
    quantity: "2",
    amount: "100",
  };
  assert.equal(letterRowProblem(row, "amount"), "");
  assert.equal(letterRowProblem({ ...row, amount: "12.5" }, "amount"), LETTER_AMOUNT_ERROR);
  assert.equal(letterRowProblem({ ...row, amount: "0" }, "amount"), LETTER_AMOUNT_ERROR);
  assert.equal(letterRowProblem({ ...row, quantity: "0" }, "quantity"), LETTER_QUANTITY_ERROR);
  assert.equal(letterRowProblem({ ...row, unit: " " }, "unit"), "واحد را وارد کنید.");
  assert.equal(letterRowProblem({ ...row, description: "" }, "description"), "شرح ردیف را وارد کنید.");
});

const info = letterSourceInfo(accidentReport(), "accident");
const baseDraft = letterNewDraft(
  "64b000000000000000000001",
  info,
  new Date("2026-12-24T10:00:00.000Z"),
);
const filledDraft = {
  ...baseDraft,
  fields: {
    ...baseDraft.fields,
    insurer: "بیمه ایران",
    branch: "شعبه مرکزی",
    letterNumber: "۱۲۳/الف",
    basis: "ماده ۱۲ آیین‌نامه",
    representative: "علی رضایی",
    phone: "۰۹۱۲۳۴۵۶۷۸۹",
    signer: "محمد محمدی",
    signerRole: "مدیرعامل",
  },
  rows: [{ ...baseDraft.rows[0], amount: "123500", pricedQuantity: "2" }],
};

run("assessment sums valid rows with BigInt and labels temp vs final", () => {
  const empty = letterAssess(baseDraft, info);
  assert.equal(empty.tableReady, false);
  assert.equal(empty.ready, false);
  assert.equal(empty.invalidRows, 1);
  assert.equal(empty.total, 0n);
  assert.equal(empty.fieldErrors.size, 6);
  assert.ok(empty.fieldErrors.has("insurer"));
  assert.ok(empty.fieldErrors.has("letterNumber"));
  assert.ok(empty.fieldErrors.has("basis"));
  assert.ok(empty.fieldErrors.has("representative"));
  assert.ok(empty.fieldErrors.has("phone"));
  assert.ok(empty.fieldErrors.has("signer"));
  assert.ok(!empty.fieldErrors.has("issueDate"));
  assert.ok(!empty.fieldErrors.has("attachments"));
  assert.ok(!empty.fieldErrors.has("branch"));
  assert.ok(empty.values.damageSummary.includes("گاردریل — خمیدگی"));
  assert.ok(letterValidationMessage(empty, baseDraft.rows.length).includes("فیلد نامه"));
  assert.ok(letterValidationMessage(empty, baseDraft.rows.length).includes("ردیف خسارت"));

  const ready = letterAssess(filledDraft, info);
  assert.equal(ready.fieldErrors.size, 0);
  assert.equal(ready.invalidRows, 0);
  assert.equal(ready.tableReady, true);
  assert.equal(ready.ready, true);
  assert.equal(ready.total, 123500n);
  assert.equal(letterModel(filledDraft, ready).totalLabel, "جمع کل");

  const manualRow = {
    ...letterMakeRow(),
    description: "دستی",
    unit: "عدد",
    quantity: "1",
    amount: "100",
  };
  const mixed = letterAssess(
    {
      ...filledDraft,
      rows: [filledDraft.rows[0], manualRow, { ...manualRow, id: "row-bad", amount: "1.5" }],
    },
    info,
  );
  assert.equal(mixed.invalidRows, 1);
  assert.equal(mixed.tableReady, false);
  assert.equal(mixed.total, 123600n);
  assert.equal(letterModel(filledDraft, mixed).totalLabel, "جمع موقت");

  const bigA = { ...manualRow, id: "row-big-a", amount: "9007199254740993", pricedQuantity: "1" };
  const bigB = { ...manualRow, id: "row-big-b", amount: "1", pricedQuantity: "1" };
  const big = letterAssess({ ...filledDraft, rows: [bigA, bigB] }, info);
  assert.equal(big.total, 9007199254740994n);
  assert.equal(showLetterMoney(big.total.toString()), "۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۴");
});

run("review warning tracks priced quantity changes", () => {
  const row = { ...baseDraft.rows[0], quantity: "2", amount: "100", pricedQuantity: "2" };
  assert.equal(letterNeedsReview(row), false);
  assert.equal(letterNeedsReview({ ...row, quantity: "3" }), true);
  assert.equal(letterNeedsReview({ ...row, quantity: "2.0" }), false);
  assert.equal(letterNeedsReview({ ...row, amount: "" }), false);
  assert.equal(letterNeedsReview({ ...row, quantity: "3", pricedQuantity: "3" }), false);
});

run("damage summary switches between auto and manual", () => {
  assert.equal(
    letterDisplayValue(baseDraft, "damageSummary", info),
    "گاردریل — خمیدگی",
  );
  const manual = {
    ...baseDraft,
    fields: { ...baseDraft.fields, damageSummary: "شرح دستی" },
  };
  assert.equal(letterDisplayValue(manual, "damageSummary", info), "شرح دستی");
  assert.equal(
    letterDisplayValue({ ...manual, fields: { ...manual.fields, damageSummary: null } }, "damageSummary", info),
    "گاردریل — خمیدگی",
  );
  const emptyRows = { ...baseDraft, rows: [] };
  assert.equal(letterDisplayValue(emptyRows, "damageSummary", info), "گاردریل، تابلو");
});

// --------------------------------------------------------------- model & markup
run("letter model builds the spec text, bank and identity", () => {
  const data = letterAssess(filledDraft, info);
  const model = letterModel(filledDraft, data);
  assert.equal(model.addressee, "شرکت محترم بیمه بیمه ایران – شعبه مرکزی");
  assert.equal(model.salutation, "با سلام و احترام؛");
  assert.equal(model.number, "۱۲۳/الف");
  assert.equal(model.date, "۱۴۰۵/۱۰/۰۳");
  assert.deepEqual(model.attachments, ["عکس ۱.jpg", "گزارش.pdf"]);
  assert.equal(model.amount, "۱۲۳٬۵۰۰");
  assert.equal(model.totalLabel, "جمع کل");
  assert.deepEqual(model.rows, [["۱", "گاردریل — خمیدگی", "عدد", "۲", "۱۲۳٬۵۰۰"]]);
  assert.equal(model.paragraphs.length, 4);
  assert.ok(model.paragraphs[0].includes("ماده ۱۲ آیین‌نامه"));
  assert.ok(model.paragraphs[0].includes("گاردریل — خمیدگی"));
  assert.ok(model.paragraphs[0].includes("۱۲۳٬۵۰۰ ریال"));
  assert.ok(model.paragraphs[1].includes("\u2066IR540140040000420220285142\u2069"));
  assert.ok(model.paragraphs[1].includes("بانک مسکن"));
  assert.ok(model.paragraphs[1].includes("سعادت‌آباد تهران"));
  assert.ok(model.paragraphs[1].includes("علی رضایی"));
  assert.ok(model.paragraphs[1].includes("\u2066۰۹۱۲۳۴۵۶۷۸۹\u2069"));
  assert.ok(model.paragraphs[2].includes("۱۰۱۰۲۳۵۶۵۷۲"));
  assert.ok(model.paragraphs[2].includes("۴۱۱۱۹۵۵۶۶۴۹۶"));
  assert.equal(model.signer, "محمد محمدی");
  assert.equal(model.signerRole, "مدیرعامل");
  assert.equal(model.company.nationalId, "10102356572");

  const branchlessDraft = {
    ...filledDraft,
    fields: { ...filledDraft.fields, branch: "" },
  };
  const branchless = letterModel(
    branchlessDraft,
    letterAssess(branchlessDraft, info),
  );
  assert.equal(branchless.addressee, "شرکت محترم بیمه بیمه ایران");

  const mehr = letterAssess(
    { ...filledDraft, fields: { ...filledDraft.fields, bank: "mehr" } },
    info,
  );
  const mehrModel = letterModel(
    { ...filledDraft, fields: { ...filledDraft.fields, bank: "mehr" } },
    mehr,
  );
  assert.ok(mehrModel.paragraphs[1].includes("IR800600000000300375243877"));
  assert.ok(mehrModel.paragraphs[1].includes("بانک مهر ایران"));
});

run("metadata and markup render header, rows and escaping", () => {
  const data = letterAssess(filledDraft, info);
  const model = letterModel(filledDraft, data);
  assert.deepEqual(letterMetadata(model), [
    ["تاریخ", "۱۴۰۵/۱۰/۰۳"],
    ["شماره", "۱۲۳/الف"],
    ["پیوست", "دارد"],
  ]);
  const noAttachmentsDraft = {
    ...filledDraft,
    fields: { ...filledDraft.fields, attachments: "" },
  };
  const noAttachments = letterModel(
    noAttachmentsDraft,
    letterAssess(noAttachmentsDraft, info),
  );
  assert.deepEqual(letterMetadata(noAttachments)[2], ["پیوست", "ندارد"]);

  const markup = letterMarkup(model);
  assert.ok(markup.includes('class="insurance-letter" lang="fa" dir="rtl"'));
  assert.ok(markup.includes('src="/letters/letterhead.png"'));
  assert.ok(markup.includes('src="/letters/footer.png"'));
  assert.ok(markup.includes("<span>تاریخ:</span>"));
  assert.ok(markup.includes("<span>شماره:</span>"));
  assert.ok(markup.includes("<span>پیوست:</span>"));
  assert.ok(markup.includes('<bdi dir="ltr" class="insurance-letter-token">IR540140040000420220285142</bdi>'));
  assert.ok(markup.includes('<th scope="col">مبلغ (ریال)</th>'));
  assert.ok(markup.includes('<th scope="row" colspan="4">جمع کل</th>'));
  assert.ok(markup.includes("محمد محمدی<br>مدیرعامل"));

  const hostile = {
    ...filledDraft,
    rows: [{ ...filledDraft.rows[0], description: 'خسارت <گاردریل> & "تست"' }],
  };
  const hostileMarkup = letterMarkup(
    letterModel(hostile, letterAssess(hostile, info)),
  );
  assert.ok(hostileMarkup.includes("&lt;گاردریل&gt; &amp; &quot;تست&quot;"));
  assert.ok(!hostileMarkup.includes("<گاردریل>"));
});

// ---------------------------------------------------------------- storage
const makeStorage = () => {
  const map = new Map();
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, value),
  };
};

run("draft keys normalize and sort source ids", () => {
  assert.deepEqual(normalizeLetterIds(["b", "a", "a", " "]), ["a", "b"]);
  assert.equal(letterDraftKey(["b", "a", "a"]), "nejat.insurance-letter.v1:a+b");
  assert.equal(letterDraftKey(["64b1", "64b0"]), "nejat.insurance-letter.v1:64b0+64b1");
});

run("draft records round-trip, conflict and validate", () => {
  const key = letterDraftKey(["64b000000000000000000001"]);
  const record = letterDraftRecord(filledDraft, [], "2026-12-24T10:00:00.000Z");
  const storage = makeStorage();
  const written = writeLetterDraft(storage, key, record, null);
  assert.equal(written.ok, true);
  assert.equal(typeof written.raw, "string");
  const read = readLetterDraft(storage, key, "64b000000000000000000001");
  assert.equal(read.notice, "");
  assert.deepEqual(read.record.fields, filledDraft.fields);
  assert.deepEqual(read.record.rows, filledDraft.rows);
  assert.equal(read.record.savedAt, record.savedAt);
  assert.equal(supportedLetterRecord(record, "64b000000000000000000001"), true);
  assert.equal(supportedLetterRecord(record, "other-id"), false);

  const conflict = writeLetterDraft(storage, key, record, null);
  assert.equal(conflict.ok, false);
  assert.equal(conflict.message, LETTER_NOTICES.conflict);
  assert.equal(writeLetterDraft(storage, key, record, written.raw).ok, true);

  const bad = makeStorage();
  bad.setItem(key, "{not json");
  assert.equal(readLetterDraft(bad, key, "id").notice, LETTER_NOTICES.unsupported);
  bad.setItem(key, JSON.stringify({ ...record, version: 2 }));
  assert.equal(readLetterDraft(bad, key, "id").notice, LETTER_NOTICES.unsupported);
  bad.setItem(key, JSON.stringify({ ...record, reportId: "another" }));
  assert.equal(readLetterDraft(bad, key, "id").notice, LETTER_NOTICES.unsupported);
  bad.setItem(key, JSON.stringify({ ...record, rows: [record.rows[0], record.rows[0]] }));
  assert.equal(readLetterDraft(bad, key, "id").notice, LETTER_NOTICES.unsupported);
  bad.setItem(key, JSON.stringify({ ...record, rows: [{ ...record.rows[0], amount: "12.5" }] }));
  assert.equal(readLetterDraft(bad, key, "id").notice, LETTER_NOTICES.unsupported);
  bad.setItem(key, JSON.stringify({ ...record, savedAt: "nope" }));
  assert.equal(readLetterDraft(bad, key, "id").notice, LETTER_NOTICES.unsupported);

  const throwing = {
    getItem() {
      throw new Error("denied");
    },
    setItem() {
      throw new Error("denied");
    },
  };
  assert.equal(readLetterDraft(throwing, key, "id").notice, LETTER_NOTICES.unavailable);
  assert.equal(writeLetterDraft(throwing, key, record, null).ok, false);
  assert.equal(readLetterDraft(makeStorage(), key, "id").notice, "");
});

run("legacy iban migrates to a known bank id", () => {
  assert.equal(
    migrateLetterFields({ ...filledDraft.fields, bank: "legacy", iban: "IR800600000000300375243877" }).bank,
    "mehr",
  );
  assert.equal(
    migrateLetterFields({ ...filledDraft.fields, bank: "legacy", iban: "IR540140040000420220285142" }).bank,
    "maskan",
  );
  assert.equal(migrateLetterFields({ ...filledDraft.fields, bank: "legacy" }).bank, "maskan");
  assert.equal(migrateLetterFields({ ...filledDraft.fields, bank: "mehr" }).bank, "mehr");
});

run("dirty check and issued snapshot lookup", () => {
  const savedState = JSON.stringify(filledDraft);
  assert.equal(letterDraftDirty(filledDraft, savedState), false);
  assert.equal(
    letterDraftDirty({ ...filledDraft, fields: { ...filledDraft.fields, insurer: "دیگر" } }, savedState),
    true,
  );
  const data = letterAssess(filledDraft, info);
  const model = letterModel(filledDraft, data);
  const issued = { at: "2026-12-24T10:05:00.000Z", draft: filledDraft, letter: model };
  assert.equal(sameLetterDraft(filledDraft, JSON.parse(JSON.stringify(filledDraft))), true);
  assert.equal(letterIssuedForDraft([issued], filledDraft).at, issued.at);
  assert.equal(letterIssuedForDraft([], filledDraft), null);
});

// ------------------------------------------------------------------ docx
const unzipStored = (bytes) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const entries = {};
  let offset = 0;
  while (
    offset + 30 <= bytes.length &&
    view.getUint32(offset, true) === 0x04034b50
  ) {
    const method = view.getUint16(offset + 8, true);
    const size = view.getUint32(offset + 18, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const name = decoder.decode(
      bytes.subarray(offset + 30, offset + 30 + nameLength),
    );
    const start = offset + 30 + nameLength + extraLength;
    entries[name] = { method, data: bytes.subarray(start, start + size) };
    offset = start + size;
  }
  return entries;
};

run("OOXML package contains letterhead, B Nazanin and table parts", () => {
  const data = letterAssess(filledDraft, info);
  const model = letterModel(filledDraft, data);
  const images = {
    header: new Uint8Array([137, 80, 78, 71, 1, 2, 3]),
    footer: new Uint8Array([4, 5, 6]),
  };
  const files = letterDocxFiles(model, LETTER_COLUMN_TITLES, images);
  const keys = Object.keys(files).sort();
  assert.deepEqual(keys, [
    "[Content_Types].xml",
    "_rels/.rels",
    "word/_rels/document.xml.rels",
    "word/_rels/footer1.xml.rels",
    "word/_rels/header1.xml.rels",
    "word/document.xml",
    "word/footer1.xml",
    "word/header1.xml",
    "word/media/contact.png",
    "word/media/letterhead.png",
    "word/styles.xml",
  ]);
  const documentXml = files["word/document.xml"];
  assert.ok(documentXml.includes('w:ascii="B Nazanin"'));
  assert.ok(documentXml.includes("<w:bidi/>"));
  assert.ok(documentXml.includes("<w:tblHeader/>"));
  assert.ok(documentXml.includes("گاردریل — خمیدگی"));
  assert.ok(documentXml.includes("جمع کل"));
  assert.ok(documentXml.includes("۱۲۳٬۵۰۰"));
  assert.ok(documentXml.includes("محمد محمدی"));
  assert.ok(documentXml.includes('r:id="rIdHeader"'));
  assert.ok(documentXml.includes('r:id="rIdFooter"'));
  assert.ok(files["word/header1.xml"].includes("تاریخ:"));
  assert.ok(files["word/header1.xml"].includes('r:embed="rIdImage"'));
  assert.ok(files["word/header1.xml"].includes("پیوست:"));
  assert.ok(files["word/footer1.xml"].includes("Contact"));
  assert.ok(files["word/styles.xml"].includes("fa-IR"));
  assert.ok(files["[Content_Types].xml"].includes("header1.xml"));
  assert.equal(files["word/media/letterhead.png"], images.header);
  assert.equal(files["word/media/contact.png"], images.footer);

  const bytes = storedZipBytes(files);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(bytes.length - 22 + 10, true), keys.length);

  const entries = unzipStored(bytes);
  assert.deepEqual(Object.keys(entries).sort(), keys);
  for (const key of keys) {
    assert.equal(entries[key].method, 0);
    if (typeof files[key] === "string") {
      assert.equal(new TextDecoder().decode(entries[key].data), files[key]);
    } else {
      assert.deepEqual(entries[key].data, files[key]);
    }
  }
  const viaHelper = letterDocxBytes(model, images);
  assert.equal(viaHelper.length, bytes.length);
  assert.equal(view.getUint32(0, true), 0x04034b50);
});

run("Word filename uses the safe report number", () => {
  assert.equal(letterDocxFilename("22/001"), "Nejat_Insurance_22_001.docx");
  assert.equal(letterDocxFilename("22-001"), "Nejat_Insurance_22-001.docx");
  assert.equal(letterDocxFilename("۲۲/۰۰۱"), "Nejat_Insurance_______.docx");
});

if (process.exitCode) {
  console.error(`\nFAILED (${pass} passed)`);
} else {
  console.log(`ok | ${pass} passed`);
}
