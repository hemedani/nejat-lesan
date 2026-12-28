import assert from "node:assert/strict";
import {
  PLATE_KIND_LABELS,
  PLATE_PART_SPECS,
  normalizePlateDigits,
  normalizePlatePart,
  plateKindFromPlaqueTypeName,
  plaqueTypeNameForKind,
  platePartsFromTuple,
  platePartsToTuple,
  plateSummary,
  validatePlateParts,
} from "./plate.js";
import { uploadKindFor } from "./review-upload.js";
import { getPatrolErrorMessage } from "./api-response.js";
import {
  buildReviewPatch,
  cloneReportForDraft,
  dateTimeInputValue,
  decisionBlockedByDirty,
  directionChoices,
  isReviewDirty,
  isoFromDateTimeInput,
  isReviewEditorLevel,
  LOCATION_SCOPE_KEYS,
  locationScopeDirty,
  locationScopePatch,
  restoreLocationScope,
  reviewFieldEditable,
  reviewOfficeEditable,
  parseKilometerInput,
  parseLocationInput,
  reviewDiff,
  reviewDraftError,
  validateLocationDraft,
} from "./review-edit.js";
import {
  buildReviewExportJson,
  buildReviewPrintHtml,
  reviewExportFilename,
} from "./review-export.js";

assert.equal(normalizePlateDigits("۱۲۳٤٥6"), "123456");
assert.equal(normalizePlateDigits("۰۰۲"), "002");
assert.equal(normalizePlateDigits("12x-34"), "1234");

assert.equal(PLATE_PART_SPECS.national.length, 4);
assert.equal(PLATE_PART_SPECS.motorcycle.length, 2);
assert.equal(PLATE_PART_SPECS.free_zone_permanent.length, 2);
assert.equal(PLATE_PART_SPECS.free_zone_temporary.length, 3);
assert.equal(PLATE_PART_SPECS.temporary_special.length, 5);
assert.equal(PLATE_PART_SPECS.unavailable.length, 0);

assert.equal(
  normalizePlatePart(PLATE_PART_SPECS.national[0], "۰۱۲۳"),
  "01",
);
assert.equal(normalizePlatePart(PLATE_PART_SPECS.national[1], "ب"), "ب");
assert.equal(normalizePlatePart(PLATE_PART_SPECS.national[1], "ي"), "ی");
assert.equal(normalizePlatePart({ key: "letter", label: "حرف", select: ["ب", "پ"] }, "ب"), "ب");
assert.equal(normalizePlatePart({ key: "letter", label: "حرف", select: ["ب", "پ"] }, "X"), "");

assert.equal(plateKindFromPlaqueTypeName("ملی"), "national");
assert.equal(plateKindFromPlaqueTypeName("موتورسیکلت"), "motorcycle");
assert.equal(plateKindFromPlaqueTypeName("گذر موقت / خاص"), "temporary_special");
assert.equal(plateKindFromPlaqueTypeName("ناشناخته"), undefined);
assert.equal(plateKindFromPlaqueTypeName(undefined), undefined);
assert.equal(plaqueTypeNameForKind("free_zone_permanent"), PLATE_KIND_LABELS.free_zone_permanent);

assert.equal(validatePlateParts("national", ["12", "ب", "345", "67"]), null);
assert.ok(validatePlateParts("national", ["1", "ب", "345", "67"]));
assert.ok(validatePlateParts("national", ["12", "Q", "345", "67"]));
assert.equal(validatePlateParts("unavailable", []), null);
assert.equal(validatePlateParts("motorcycle", ["123", "45678"]), null);
assert.ok(validatePlateParts("motorcycle", ["12", "45678"]));
assert.equal(validatePlateParts("free_zone_permanent", ["12345", "67"]), null);
assert.equal(validatePlateParts("free_zone_temporary", ["12345", "67", "8901"]), null);
assert.ok(validatePlateParts("free_zone_temporary", ["1234", "67", "8901"]));
assert.equal(validatePlateParts("temporary_special", ["12", "345", "67", "89", "9"]), null);
assert.equal(validatePlateParts("temporary_special", ["12", "345", "67", "89", "90"]), null);
assert.ok(validatePlateParts("temporary_special", ["12", "345", "67", "89"]));
assert.ok(validatePlateParts("temporary_special", ["12", "345", "67", "89", "901"]));

assert.deepEqual(platePartsToTuple(["12", "ب", "345"]), ["12", "ب", "345"]);
assert.equal(plateSummary("national", ["12", "ب", "345", "67"]), "۱۲ ب ۳۴۵ ایران ۶۷");
assert.equal(plateSummary("unavailable", []), "");
assert.equal(plateSummary("motorcycle", ["123", "45678"]), "۱۲۳ ۴۵۶۷۸");
assert.equal(plateSummary("temporary_special", ["12", "345", "67", "89", "9"]), "۱۲ ۳۴۵ ۶۷ ۸۹ ۹");

assert.deepEqual(
  platePartsFromTuple("national", platePartsToTuple(["12", "ب", "345", "67"])),
  ["12", "ب", "345", "67"],
);
assert.deepEqual(
  platePartsFromTuple("national", ["12", "ب", "345", "67"]),
  ["12", "ب", "345", "67"],
);
assert.deepEqual(
  platePartsFromTuple("national", "12 ب 345 ایران 67"),
  ["12", "ب", "345", "67"],
);
assert.deepEqual(
  platePartsFromTuple("temporary_special", platePartsToTuple(["12", "345", "67", "89", "9"])),
  ["12", "345", "67", "89", "9"],
);
assert.deepEqual(
  platePartsFromTuple("free_zone_temporary", ["12345", "67", "8901"]),
  ["12345", "67", "8901"],
);
assert.deepEqual(platePartsFromTuple("unavailable", []), []);
assert.deepEqual(platePartsFromTuple("national", undefined), ["", "", "", ""]);
assert.deepEqual(
  platePartsFromTuple("motorcycle", undefined),
  ["", ""],
);

assert.equal(uploadKindFor({ name: "a.png", type: "image/png" }), "image");
assert.equal(uploadKindFor({ name: "a.mp4", type: "video/mp4" }), "video");
assert.equal(uploadKindFor({ name: "a.geojson", type: "application/geo+json" }), "geo");
assert.equal(uploadKindFor({ name: "a.json", type: "application/json" }), "geo");
assert.equal(uploadKindFor({ name: "a.geojson", type: "" }), "geo");
assert.equal(uploadKindFor({ name: "a.pdf", type: "application/pdf" }), "doc");
assert.equal(uploadKindFor({ name: "a.docx", type: "" }), "doc");

const baseline = {
  _id: "a1", report_id: "REP-2026-000001", serial: 1,
  review_status: "under_review", updatedAt: "2026-12-23T10:00:00.000Z",
  kilometer: 44, meter: 300, travel_direction: "تهران - قم",
  location: { type: "Point", coordinates: [51.4, 35.7] },
  attachments: [{ _id: "f1", name: "a.png" }],
  road_defects: [{ _id: "d1", name: "چاله" }],
  vehicle_dtos: [{ plaque_no: ["12", "ب", "345"], passenger_dtos: [] }],
};
assert.equal(isReviewDirty("accident", baseline, baseline), false);
const draft = {
  ...baseline, kilometer: 45,
  attachments: [], road_defects: [],
  vehicle_dtos: [{ ...baseline.vehicle_dtos[0], plaque_no: ["12", "ب", "345", "67"] }],
};
const patch = buildReviewPatch("accident", baseline, draft);
assert.equal(patch.kilometer, 45);
assert.deepEqual(patch.roadDefectsIds, []);
assert.deepEqual(patch.attachmentsIds, []);
assert.equal(patch.vehicle_dtos[0].plaque_no[3], "67");
assert.equal(decisionBlockedByDirty("approve", true), true);
assert.equal(decisionBlockedByDirty("complete", true), true);
assert.equal(decisionBlockedByDirty("return", true), false);
assert.equal(decisionBlockedByDirty("start_review", true), false);
assert.equal(decisionBlockedByDirty("complete", false), false);
assert.ok(reviewDiff("accident", baseline, draft).some((r) => r.label === "کیلومتر"));
const arrayRow = reviewDiff("accident", baseline, draft).find((r) => r.key === "roadDefectsIds");
assert.equal(arrayRow.before, "۱ مورد");
assert.equal(arrayRow.after, "۰ مورد");
assert.equal(reviewDiff("accident", baseline, draft).find((r) => r.key === "attachmentsIds").group, "office");
const officeDraft = {
  ...baseline,
  office_notes: "توضیح تکمیلی",
  sketch_series: "۰۰۱۲",
  sketch_serial: "۹۸۷۶",
};
const officePatch = buildReviewPatch("accident", baseline, officeDraft);
assert.equal(officePatch.office_notes, "توضیح تکمیلی");
assert.equal(officePatch.sketch_series, "۰۰۱۲");
assert.equal(officePatch.sketch_serial, "۹۸۷۶");
assert.equal(isReviewDirty("accident", baseline, officeDraft), true);
for (const key of ["office_notes", "sketch_series", "sketch_serial"]) {
  assert.equal(
    reviewDiff("accident", baseline, officeDraft).find((r) => r.key === key).group,
    "office",
  );
}
const incidentOfficePatch = buildReviewPatch(
  "incident_report",
  { _id: "i1", office_notes: "قدیمی" },
  { _id: "i1", office_notes: "جدید", sketch_series: "۱" },
);
assert.equal(incidentOfficePatch.office_notes, "جدید");
assert.equal("sketch_series" in incidentOfficePatch, false);
assert.ok(reviewDraftError("accident", baseline, { ...baseline, sketch_series: "۱۲a" }));
assert.equal(parseKilometerInput("44+300").kilometer, 44);
assert.equal(parseKilometerInput("44+300").meter, 300);
assert.equal(parseKilometerInput("44.3").kilometer, 44);
assert.equal(parseKilometerInput("44.3").meter, 300);
assert.equal(parseKilometerInput("44.300").meter, 300);
assert.equal(parseKilometerInput("44").kilometer, 44);
assert.equal(parseKilometerInput("44", "300").meter, 300);
assert.equal(parseKilometerInput("0+999").meter, 999);
assert.ok(parseKilometerInput("-1+0").error);
assert.ok(parseKilometerInput("44+1000").error);
assert.ok(parseKilometerInput("abc").error);
assert.ok(parseKilometerInput("44", "1000").error);
assert.ok(parseLocationInput("91", "51").error);
assert.ok(parseLocationInput("abc", "51").error);
assert.equal(parseLocationInput("35.7", "51.4").point.coordinates[0], 51.4);
assert.equal(parseLocationInput("35.7", "51.4").point.coordinates[1], 35.7);
assert.ok(reviewDraftError("accident", baseline, { ...baseline, vehicle_dtos: [{ plaque_no: ["1", "ب", "345"] }] }));
assert.ok(reviewDraftError("accident", baseline, { ...baseline, vehicle_dtos: [{ year: 1200 }] }));
assert.ok(reviewDraftError("accident", baseline, { ...baseline, people_dtos: [{ age: 130 }] }));
assert.ok(reviewDraftError("accident", baseline, { ...baseline, facility_damage_dtos: [{ quantity: 0 }] }));
assert.ok(reviewDraftError("accident", baseline, { ...baseline, dead_count: -1 }));
assert.ok(reviewDraftError("accident", baseline, { ...baseline, meter: 1000 }));
assert.ok(reviewDraftError("accident", baseline, { ...baseline, location: { type: "Point", coordinates: [999, 35] } }));
assert.equal(reviewDraftError("accident", baseline, baseline), null);
assert.equal(reviewDraftError("incident_report", { _id: "i1", description: "a" }, { _id: "i1", description: "b" }), null);
assert.ok(reviewDraftError("incident_report", { _id: "i1", gps_accuracy: 1 }, { _id: "i1", gps_accuracy: -1 }));
assert.deepEqual(
  buildReviewPatch("incident_report", { _id: "i1", description: "a", province: { _id: "p1", name: "تهران" } }, { _id: "i1", description: "b", province: { _id: "p2", name: "قم" } }),
  { description: "b", provinceId: "p2" },
);
assert.equal(
  buildReviewPatch("accident", { _id: "a1", travel_direction: "x" }, { _id: "a1" }).travel_direction,
  null,
);
assert.equal(
  buildReviewPatch("accident", { _id: "a1", province: { _id: "p1", name: "تهران" } }, { _id: "a1" }).provinceId,
  null,
);
const clone = cloneReportForDraft(baseline);
clone.vehicle_dtos[0].plaque_no[0] = "99";
assert.equal(baseline.vehicle_dtos[0].plaque_no[0], "12");
const dateTime = isoFromDateTimeInput("2026-12-23T10:00");
assert.ok(dateTime && dateTime.includes("T"));
assert.equal(dateTimeInputValue(dateTime), "2026-12-23T10:00");
assert.equal(dateTimeInputValue(undefined), "");
assert.equal(dateTimeInputValue("not-a-date"), "");
assert.equal(isoFromDateTimeInput(""), undefined);
const json = buildReviewExportJson("accident", baseline, new Date("2026-12-23T00:00:00Z"));
assert.equal(JSON.parse(json).source, "accident");
assert.equal(JSON.parse(json).exportedAt, "2026-12-23T00:00:00.000Z");
assert.equal(reviewExportFilename("accident", baseline), "report-REP-2026-000001.json");
assert.equal(reviewExportFilename("accident", { _id: "a1", report_id: "REP/2026 001" }), "report-REP-2026-001.json");
assert.equal(reviewExportFilename("accident", { _id: "a1" }), "report-a1.json");
const printHtml = buildReviewPrintHtml("accident", { ...baseline, travel_direction: "<x>" });
assert.ok(printHtml.includes("&lt;x&gt;"));
assert.ok(printHtml.includes('dir="rtl"'));
assert.ok(printHtml.includes("چاپ نسخه ذخیره‌شده"));

for (const msg of [
  "گزارش هم‌زمان تغییر کرده است. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.",
  "ویرایش فیلدهای گزارش فقط در وضعیت «در حال بررسی» امکان‌پذیر است",
  "ویرایش مستندات گزارش پس از تکمیل امکان‌پذیر نیست",
  "هیچ تغییری برای ذخیره وجود ندارد",
  "فایل انتخاب‌شده یافت نشد یا قابل پیوست نیست",
]) {
  assert.equal(getPatrolErrorMessage(new Error(msg)), msg);
}

assert.equal(reviewFieldEditable("under_review"), true);
assert.equal(reviewFieldEditable("approved"), false);
assert.equal(reviewOfficeEditable("under_review"), true);
assert.equal(reviewOfficeEditable("approved"), true);
assert.equal(reviewOfficeEditable("completed"), false);
assert.equal(isReviewEditorLevel("Manager"), true);
assert.equal(isReviewEditorLevel("Patrol"), false);
assert.equal(isReviewEditorLevel(undefined), false);

// Location scope helpers for the map case workflow
assert.deepEqual(LOCATION_SCOPE_KEYS, ["location", "travel_direction", "laneId"]);
const locationBaseline = {
  ...baseline,
  lane: { _id: "l1", name: "خط ۱" },
  dead_count: 1,
};
const locationDraft = {
  ...locationBaseline,
  location: { type: "Point", coordinates: [52, 36] },
  travel_direction: "قم به تهران",
  lane: { _id: "l2", name: "خط ۲" },
  dead_count: 2,
};
assert.deepEqual(locationScopePatch("accident", locationBaseline, locationDraft), {
  location: locationDraft.location,
  travel_direction: "قم به تهران",
  laneId: "l2",
});
assert.equal("dead_count" in locationScopePatch("accident", locationBaseline, locationDraft), false);
const reportLocationBaseline = {
  _id: "i1",
  location: { type: "Point", coordinates: [51.4, 35.7] },
  travel_direction: "تهران - قم",
  description: "قبل",
};
const reportLocationDraft = {
  ...reportLocationBaseline,
  location: { type: "Point", coordinates: [52, 36] },
  travel_direction: "قم به تهران",
  description: "بعد",
};
const reportLocationPatch = locationScopePatch(
  "incident_report",
  reportLocationBaseline,
  reportLocationDraft,
);
assert.deepEqual(reportLocationPatch, {
  location: reportLocationDraft.location,
  travel_direction: "قم به تهران",
});
assert.equal("laneId" in reportLocationPatch, false);

assert.equal(
  locationScopeDirty("accident", locationBaseline, { ...locationBaseline, dead_count: 5 }),
  false,
);
assert.equal(locationScopeDirty("accident", locationBaseline, locationDraft), true);
assert.equal(
  locationScopeDirty("accident", locationBaseline, {
    ...locationBaseline,
    travel_direction: "تغییر",
  }),
  true,
);
assert.equal(
  locationScopeDirty("accident", locationBaseline, {
    ...locationBaseline,
    lane: { _id: "l3", name: "خط ۳" },
  }),
  true,
);
assert.equal(
  locationScopeDirty("accident", locationBaseline, {
    ...locationBaseline,
    location: { type: "Point", coordinates: [49, 33] },
  }),
  true,
);

const restored = restoreLocationScope("accident", locationBaseline, locationDraft);
assert.deepEqual(restored.location, locationBaseline.location);
assert.equal(restored.travel_direction, locationBaseline.travel_direction);
assert.deepEqual(restored.lane, locationBaseline.lane);
assert.equal(restored.dead_count, 2);
assert.notEqual(restored, locationDraft);
assert.notEqual(restored.location, locationBaseline.location);
assert.notEqual(restored.lane, locationBaseline.lane);
assert.deepEqual(locationDraft.location, { type: "Point", coordinates: [52, 36] });
assert.equal(locationDraft.travel_direction, "قم به تهران");
assert.equal(locationDraft.dead_count, 2);
assert.equal(locationBaseline.location.coordinates[0], 51.4);
const reportRestored = restoreLocationScope(
  "incident_report",
  reportLocationBaseline,
  reportLocationDraft,
);
assert.deepEqual(reportRestored.location, reportLocationBaseline.location);
assert.equal(reportRestored.travel_direction, reportLocationBaseline.travel_direction);
assert.equal(reportRestored.description, "بعد");

const canonicalDirections = [
  { value: "اهواز به بندر امام", label: "اهواز به بندر امام" },
  { value: "بندر امام به اهواز", label: "بندر امام به اهواز" },
];
assert.deepEqual(directionChoices(), canonicalDirections);
assert.deepEqual(directionChoices(undefined), canonicalDirections);
assert.deepEqual(directionChoices("اهواز به بندر امام"), canonicalDirections);
assert.deepEqual(directionChoices("  بندر امام به اهواز  "), canonicalDirections);
assert.deepEqual(directionChoices("محور شرق"), [
  ...canonicalDirections,
  { value: "محور شرق", label: "محور شرق" },
]);
assert.deepEqual(directionChoices(""), canonicalDirections);

assert.equal(
  validateLocationDraft("accident", {
    ...locationBaseline,
    location: { type: "Point", coordinates: [51.123457, 35.123457] },
    travel_direction: "اهواز به بندر امام",
  }),
  null,
);
assert.equal(validateLocationDraft("accident", locationBaseline), null);
assert.equal(
  validateLocationDraft("incident_report", {
    _id: "i1",
    travel_direction: "تهران - قم",
  }),
  "مختصات مکانی نامعتبر است",
);
assert.equal(
  validateLocationDraft("accident", {
    ...locationBaseline,
    location: { type: "Point", coordinates: [181, 35] },
  }),
  "مختصات مکانی نامعتبر است",
);
assert.equal(
  validateLocationDraft("incident_report", {
    ...locationBaseline,
    location: null,
  }),
  "مختصات مکانی نامعتبر است",
);

console.log("review-edit helpers: all assertions passed");
