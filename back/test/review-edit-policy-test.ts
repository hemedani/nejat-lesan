import { assert, assertEquals } from "https://deno.land/std@0.208.0/testing/asserts.ts";
import {
  isReviewEditorLevel,
  REVIEW_EDITABLE_KEYS,
  reviewEditRefusal,
  reviewFieldEditable,
  reviewOfficeEditable,
  reviewPatchValueError,
  reviewFormAnswersEditable,
  toAsciiDigits,
} from "../src/shared/reviewEditPolicy.ts";
import { splitReviewRelations } from "../src/shared/reviewRelations.ts";

Deno.test("editor levels and state locks", () => {
  assert(isReviewEditorLevel("Manager"));
  assert(isReviewEditorLevel("Ghost"));
  assert(isReviewEditorLevel("OrgHead"));
  assert(isReviewEditorLevel("UnitHead"));
  assert(!isReviewEditorLevel("Patrol"));
  assert(reviewFieldEditable("under_review"));
  assert(!reviewFieldEditable("approved"));
  assert(!reviewFieldEditable("completed"));
  assert(reviewOfficeEditable("under_review"));
  assert(reviewOfficeEditable("approved"));
  assert(!reviewOfficeEditable("completed"));
  assert(!reviewOfficeEditable("rejected"));
  assert(reviewFormAnswersEditable("under_review"));
  assert(!reviewFormAnswersEditable("approved"));
  assert(!reviewFormAnswersEditable("rejected"));
  assertEquals(toAsciiDigits("۱۲۳٤٥"), "12345");
});

Deno.test("field vs office refusal", () => {
  assertEquals(
    reviewEditRefusal({ source: "accident", status: "under_review", keys: ["location"] }),
    null,
  );
  assertEquals(
    reviewEditRefusal({ source: "accident", status: "approved", keys: ["attachmentsIds"] }),
    null,
  );
  assert(
    reviewEditRefusal({ source: "accident", status: "approved", keys: ["location"] })!
      .includes("در حال بررسی"),
  );
  assert(
    reviewEditRefusal({ source: "incident_report", status: "completed", keys: ["attachmentsIds"] })!
      .includes("تکمیل"),
  );
  assertEquals(
    reviewEditRefusal({ source: "accident", status: "under_review", keys: [] }),
    "هیچ تغییری برای ذخیره وجود ندارد",
  );
  assert(
    reviewEditRefusal({ source: "accident", status: "under_review", keys: ["serial"] })!
      .includes("قابل تغییر نیست"),
  );
  assert(REVIEW_EDITABLE_KEYS.accident.field.includes("vehicle_dtos"));
  assert(REVIEW_EDITABLE_KEYS.incident_report.office.includes("attachmentsIds"));
  assert(REVIEW_EDITABLE_KEYS.accident.office.includes("office_notes"));
  assert(REVIEW_EDITABLE_KEYS.accident.office.includes("sketch_series"));
  assert(REVIEW_EDITABLE_KEYS.accident.office.includes("sketch_serial"));
  assert(REVIEW_EDITABLE_KEYS.incident_report.office.includes("office_notes"));
  assertEquals(
    reviewEditRefusal({ source: "accident", status: "under_review", keys: ["office_notes", "sketch_serial"] }),
    null,
  );
  assert(
    reviewEditRefusal({ source: "accident", status: "rejected", keys: ["office_notes"] })!
      .includes("تکمیل"),
  );
});

Deno.test("value ranges", () => {
  assertEquals(
    reviewPatchValueError("accident", {
      location: { type: "Point", coordinates: [51.4, 35.7] },
      kilometer: 44,
      meter: 300,
    }),
    null,
  );
  assert(reviewPatchValueError("accident", {
    location: { type: "Point", coordinates: [200, 35] },
  })!);
  assert(reviewPatchValueError("accident", { kilometer: -1 })!);
  assert(reviewPatchValueError("accident", { meter: 1000 })!);
  assert(reviewPatchValueError("accident", { dead_count: -1 })!);
  assert(reviewPatchValueError("incident_report", { gps_accuracy: -1 })!);
  assertEquals(
    reviewPatchValueError("accident", { sketch_series: "۱۲۳", sketch_serial: "00٤۲" }),
    null,
  );
  assert(reviewPatchValueError("accident", { sketch_serial: "12a" })!);
});

Deno.test("relation split, clears and attachments", () => {
  const { doc, relations } = splitReviewRelations("accident", {
    kilometer: 44,
    attachmentsIds: [],
    roadDefectsIds: [],
    collisionTypeId: null,
  });
  assertEquals(doc, { kilometer: 44 });
  assertEquals(relations.attachments, { _ids: [] });
  assertEquals(relations.road_defects, { _ids: [] });
  assertEquals(relations.collision_type, { _ids: [] });
  assert(!("attachmentsIds" in doc));
  assert(!("roadDefectsIds" in doc));
  assert(!("collisionTypeId" in doc));
});
