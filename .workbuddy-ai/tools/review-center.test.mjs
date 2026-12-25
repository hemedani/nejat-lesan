import assert from "node:assert/strict";

import {
  REVIEW_ARCHIVE_STATUSES,
  REVIEW_CENTER_PAGE_SIZE,
  REVIEW_QUEUE_STATUSES,
  effectiveDateBound,
  formatJalaliInput,
  parseJalaliInput,
  parseReviewCenterSearch,
  toOversightFilters,
  toRequestDate,
  toReviewCenterQuery,
  validateReviewDateFilters,
} from "./review-queue.js";
import { shouldAutoStartReview, caseNotice } from "./review-case.js";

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

// --------------------------------------------------------------- mode defaults
run("queue default filters", () => {
  assert.deepEqual(parseReviewCenterSearch("", "queue"), { page: 1 });
});
run("archive default filters", () => {
  assert.deepEqual(parseReviewCenterSearch(new URLSearchParams(), "archive"), { page: 1 });
});
run("queue statuses", () => {
  assert.deepEqual(REVIEW_QUEUE_STATUSES, ["submitted", "under_review", "returned"]);
});
run("archive statuses", () => {
  assert.deepEqual(REVIEW_ARCHIVE_STATUSES, ["approved", "completed"]);
});
run("page size", () => {
  assert.equal(REVIEW_CENTER_PAGE_SIZE, 10);
});

// ------------------------------------------------------------- status parsing
run("queue round-trips under_review", () => {
  assert.equal(parseReviewCenterSearch("status=under_review", "queue").status, "under_review");
});
run("archive round-trips approved", () => {
  assert.equal(parseReviewCenterSearch("status=approved", "archive").status, "approved");
});
run("queue ignores archive status", () => {
  assert.equal(parseReviewCenterSearch("status=approved", "queue").status, undefined);
});
run("archive ignores queue status", () => {
  assert.equal(parseReviewCenterSearch("status=submitted", "archive").status, undefined);
});

// ----------------------------------------------------------------- page parsing
for (const raw of ["page=0", "page=-2", "page=2.5", "page=abc", "page="]) {
  run(`invalid page ${raw} -> 1`, () => {
    assert.equal(parseReviewCenterSearch(raw, "queue").page, 1);
  });
}
run("valid page preserved", () => {
  assert.equal(parseReviewCenterSearch("page=4", "queue").page, 4);
});

// ---------------------------------------------------------- empty value parsing
run("whitespace search omitted", () => {
  assert.equal(parseReviewCenterSearch("search=%20%20", "queue").search, undefined);
});
run("empty type omitted", () => {
  assert.equal(parseReviewCenterSearch("type=", "queue").groupKeys, undefined);
});
run("group keys split from type", () => {
  assert.deepEqual(parseReviewCenterSearch("type=accident,form1", "queue").groupKeys, [
    "accident",
    "form1",
  ]);
});
run("invalid status omitted", () => {
  assert.equal(parseReviewCenterSearch("status=bogus", "queue").status, undefined);
});

// ------------------------------------------------------------ query serialization
run("query round-trips all fields", () => {
  const filters = {
    page: 2,
    status: "under_review",
    search: "abc",
    groupKeys: ["accident", "form1"],
    dateFrom: "2026-01-01",
    dateTo: "2026-02-01",
  };
  const query = toReviewCenterQuery(filters);
  const parsed = new URLSearchParams(query);
  assert.equal(parsed.get("page"), "2");
  assert.equal(parsed.get("status"), "under_review");
  assert.equal(parsed.get("search"), "abc");
  assert.equal(parsed.get("type"), "accident,form1");
  assert.equal(parsed.get("dateFrom"), "2026-01-01");
  assert.equal(parsed.get("dateTo"), "2026-02-01");
  assert.deepEqual(
    parseReviewCenterSearch(query, "queue"),
    { ...filters },
  );
});
run("query omits defaults and empties", () => {
  const parsed = new URLSearchParams(
    toReviewCenterQuery({
      page: 1,
      search: "   ",
      groupKeys: [],
      dateFrom: "",
      dateTo: " ",
    }),
  );
  assert.equal(parsed.get("page"), null);
  assert.equal(parsed.get("search"), null);
  assert.equal(parsed.get("type"), null);
  assert.equal(parsed.get("dateFrom"), null);
  assert.equal(parsed.get("dateTo"), null);
});

// ------------------------------------------------------------ oversight mapping
run("queue default toOversightFilters", () => {
  assert.deepEqual(toOversightFilters({ page: 1 }, "queue"), {
    page: 1,
    limit: 10,
    sort: "queue",
    includeMap: true,
    reviewStatus: ["submitted", "under_review", "returned"],
    scopeReviewStatus: ["submitted", "under_review", "returned"],
  });
});
run("archive default toOversightFilters", () => {
  assert.deepEqual(toOversightFilters({ page: 1 }, "archive"), {
    page: 1,
    limit: 10,
    sort: "queue",
    includeMap: true,
    reviewStatus: ["approved", "completed"],
    scopeReviewStatus: ["approved", "completed"],
  });
});
run("map mode fixed accident scope and geometry", () => {
  const geometry = {
    type: "Polygon",
    coordinates: [[[51, 35], [52, 35], [52, 36], [51, 35]]],
  };
  const result = toOversightFilters(
    {
      page: 2,
      status: "approved",
      groupKeys: ["form1"],
      number: " R-1 ",
      accidentTypes: ["فوتی"],
      collisionTypes: ["رگباری"],
      officerIds: ["id1"],
      travelDirection: "EAST",
      sendFrom: "1405/08/01",
      sendTo: "1405/08/28",
    },
    "map",
    "org1",
    geometry,
  );
  assert.equal(result.includeMap, true);
  assert.equal(result.sort, "queue");
  assert.equal(result.limit, 10);
  assert.equal(result.page, 2);
  assert.equal(result.organizationId, "org1");
  assert.deepEqual(result.reviewStatus, ["approved"]);
  assert.deepEqual(result.scopeReviewStatus, ["approved", "completed"]);
  assert.deepEqual(result.groupKeys, ["accident"]);
  assert.deepEqual(result.scopeGroupKeys, ["accident"]);
  assert.equal(result.number, "R-1");
  assert.deepEqual(result.accidentTypes, ["فوتی"]);
  assert.deepEqual(result.collisionTypes, ["رگباری"]);
  assert.deepEqual(result.officerIds, ["id1"]);
  assert.equal(result.travelDirection, "EAST");
  assert.equal(result.sendFrom, toRequestDate("1405/08/01"));
  assert.equal(result.sendTo, "2026-11-19");
  assert.deepEqual(result.geometry, geometry);
});
run("queue and archive omit scopeGroupKeys and geometry", () => {
  const queueResult = toOversightFilters(
    { page: 1, groupKeys: ["form1"] },
    "queue",
  );
  assert.equal(queueResult.scopeGroupKeys, undefined);
  assert.equal(queueResult.geometry, undefined);
  assert.deepEqual(queueResult.groupKeys, ["form1"]);
  const archiveResult = toOversightFilters({ page: 1 }, "archive");
  assert.equal(archiveResult.scopeGroupKeys, undefined);
  assert.equal(archiveResult.geometry, undefined);
});
run("toOversightFilters resolves presets", () => {
  const result = toOversightFilters(
    { page: 1, eventPreset: "7", sendPreset: "30" },
    "queue",
  );
  assert.match(result.dateFrom, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(result.dateTo, undefined);
  assert.match(result.sendFrom, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(result.sendTo, undefined);
});
run("selected status in mode", () => {
  assert.deepEqual(
    toOversightFilters({ page: 1, status: "under_review" }, "queue").reviewStatus,
    ["under_review"],
  );
});
run("wrong-mode status falls back to archive defaults", () => {
  assert.deepEqual(
    toOversightFilters({ page: 1, status: "submitted" }, "archive").reviewStatus,
    ["approved", "completed"],
  );
});
run("organizationId included only when provided", () => {
  assert.equal(toOversightFilters({ page: 1 }, "queue").organizationId, undefined);
  assert.equal(
    toOversightFilters({ page: 1 }, "queue", "org1").organizationId,
    "org1",
  );
});
run("filters carry search dates and types", () => {
  assert.deepEqual(
    toOversightFilters(
      {
        page: 3,
        search: "  abc ",
        dateFrom: "1405/08/01",
        dateTo: "1405/08/28",
        groupKeys: ["accident"],
      },
      "queue",
      "org1",
    ),
    {
      page: 3,
      limit: 10,
      sort: "queue",
      includeMap: true,
      organizationId: "org1",
      reviewStatus: ["submitted", "under_review", "returned"],
      scopeReviewStatus: ["submitted", "under_review", "returned"],
      search: "abc",
      dateFrom: toRequestDate("1405/08/01"),
      dateTo: "2026-11-19",
      groupKeys: ["accident"],
    },
  );
});

// ------------------------------------------------------- new query keys & modes
run("map parse ignores status and type", () => {
  assert.deepEqual(parseReviewCenterSearch("status=approved&type=accident", "map"), {
    page: 1,
  });
});
run("map serialization omits status and type", () => {
  const filters = {
    page: 2,
    status: "approved",
    groupKeys: ["accident", "form1"],
    number: "R-12",
    accidentTypes: ["فوتی", "جرحی"],
    collisionTypes: ["رگباری"],
    officerIds: ["id1", "id2"],
    travelDirection: "WEST",
    sendFrom: "1405/08/01",
    sendTo: "1405/08/28",
    eventPreset: "30",
    sendPreset: "7",
  };
  const query = toReviewCenterQuery(filters, "map");
  const params = new URLSearchParams(query);
  assert.equal(params.get("status"), null);
  assert.equal(params.get("type"), null);
  const { status: _status, groupKeys: _groupKeys, ...rest } = filters;
  assert.deepEqual(parseReviewCenterSearch(query, "map"), rest);
});
run("new query keys parse and validate", () => {
  const parsed = parseReviewCenterSearch(
    "number=%20R-12%20&severity=فوتی,جرحی&collision=رگباری&officer=id1,id2&direction=WEST&eventPreset=30&sendPreset=365&sendFrom=1405/08/01&sendTo=1405/08/28",
    "queue",
  );
  assert.equal(parsed.number, "R-12");
  assert.deepEqual(parsed.accidentTypes, ["فوتی", "جرحی"]);
  assert.deepEqual(parsed.collisionTypes, ["رگباری"]);
  assert.deepEqual(parsed.officerIds, ["id1", "id2"]);
  assert.equal(parsed.travelDirection, "WEST");
  assert.equal(parsed.eventPreset, "30");
  assert.equal(parsed.sendPreset, "365");
  assert.equal(parsed.sendFrom, "1405/08/01");
  assert.equal(parsed.sendTo, "1405/08/28");
  const dropped = parseReviewCenterSearch(
    "direction=NORTH&eventPreset=10&sendPreset=abc&severity=&collision=&officer=&number=",
    "queue",
  );
  assert.deepEqual(dropped, { page: 1 });
});
run("query dates canonicalize Persian digits", () => {
  assert.equal(
    parseReviewCenterSearch("dateFrom=۱۴۰۵/۰۸/۲۸", "queue").dateFrom,
    "1405/08/28",
  );
});

// --------------------------------------------------------------- Jalali dates
run("Jalali conversion", () => {
  assert.deepEqual(parseJalaliInput("۱۴۰۵/۰۸/۲۸"), {
    year: 2026,
    month: 11,
    day: 19,
  });
  assert.deepEqual(parseJalaliInput("1405/08/28"), {
    year: 2026,
    month: 11,
    day: 19,
  });
  assert.equal(formatJalaliInput({ year: 2026, month: 11, day: 19 }), "1405/08/28");
  assert.equal(parseJalaliInput("1405/12/30"), null);
  assert.equal(parseJalaliInput("abc"), null);
  assert.equal(parseJalaliInput(""), null);
  assert.equal(parseJalaliInput(undefined), null);
  assert.equal(toRequestDate("۱۴۰۵/۰۸/۲۸"), "2026-11-19");
  assert.equal(toRequestDate("abc"), undefined);
});
run("effectiveDateBound presets and manual bounds", () => {
  const now = new Date(2026, 10, 19);
  assert.deepEqual(effectiveDateBound(undefined, undefined, "7", now), {
    dateFrom: "2026-11-13",
  });
  assert.deepEqual(effectiveDateBound(undefined, undefined, "30", now), {
    dateFrom: "2026-10-21",
  });
  assert.deepEqual(effectiveDateBound(undefined, undefined, "365", now), {
    dateFrom: "2025-11-20",
  });
  assert.deepEqual(effectiveDateBound(undefined, undefined, undefined, now), {});
  assert.deepEqual(effectiveDateBound("1405/08/28", undefined, "7", now), {
    dateFrom: "2026-11-19",
  });
  assert.deepEqual(effectiveDateBound("1405/08/14", undefined, "7", now), {
    dateFrom: "2026-11-13",
  });
  assert.deepEqual(effectiveDateBound(undefined, "1405/08/28", "7", now), {
    dateFrom: "2026-11-13",
    dateTo: "2026-11-19",
  });
  assert.deepEqual(effectiveDateBound("abc", "1405/12/30", "7", now), {
    dateFrom: "2026-11-13",
  });
  assert.deepEqual(effectiveDateBound("1405/08/28", "1405/08/01", undefined, now), {
    dateFrom: "2026-11-19",
    dateTo: toRequestDate("1405/08/01"),
  });
});
run("validateReviewDateFilters warnings", () => {
  assert.deepEqual(validateReviewDateFilters({}), []);
  assert.deepEqual(
    validateReviewDateFilters({
      dateFrom: "bad",
      dateTo: "1405/12/30",
      sendFrom: "x",
      sendTo: "y",
    }),
    [
      { field: "occurrenceFrom", message: "زمان وقوع از نامعتبر است." },
      { field: "occurrenceTo", message: "زمان وقوع تا نامعتبر است." },
      { field: "sendFrom", message: "ارسال از نامعتبر است." },
      { field: "sendTo", message: "ارسال تا نامعتبر است." },
    ],
  );
  assert.deepEqual(
    validateReviewDateFilters({
      dateFrom: "1405/08/28",
      dateTo: "1405/08/01",
      sendFrom: "1405/08/28",
      sendTo: "1405/08/01",
    }),
    [
      {
        field: "occurrenceRange",
        message: "تاریخ «از» باید پیش از تاریخ «تا» باشد.",
      },
      {
        field: "sendRange",
        message: "تاریخ «از» باید پیش از تاریخ «تا» باشد.",
      },
    ],
  );
  assert.deepEqual(
    validateReviewDateFilters({ dateTo: "1405/08/01", eventPreset: "7" }),
    [],
  );
});

// -------------------------------------------------------------- auto start rule
run("auto-start submitted + synced", () => {
  assert.equal(shouldAutoStartReview({ review_status: "submitted", sync_status: "synced" }), true);
});
run("auto-start submitted + queued", () => {
  assert.equal(shouldAutoStartReview({ review_status: "submitted", sync_status: "queued" }), true);
});
run("auto-start missing review_status treated as submitted", () => {
  assert.equal(shouldAutoStartReview({ sync_status: "synced" }), true);
});
for (const review_status of ["under_review", "returned", "approved", "completed"]) {
  run(`auto-start false for review_status ${review_status}`, () => {
    assert.equal(shouldAutoStartReview({ review_status, sync_status: "synced" }), false);
  });
}
for (const sync_status of ["draft", "syncing", "rejected", undefined]) {
  run(`auto-start false for sync_status ${String(sync_status)}`, () => {
    assert.equal(
      shouldAutoStartReview({ review_status: "submitted", sync_status }),
      false,
    );
  });
}

// ------------------------------------------------------------------ case notices
run("returned with reason is amber", () => {
  const notice = caseNotice({ review_status: "returned", review_reason: "شرح ناقص" });
  assert.equal(notice?.tone, "amber");
  assert.match(notice?.message ?? "", /شرح ناقص/);
});
run("sync rejected with reason is rose", () => {
  const notice = caseNotice({ sync_status: "rejected", rejection_reason: "خطای همگام‌سازی" });
  assert.equal(notice?.tone, "rose");
  assert.match(notice?.message ?? "", /خطای همگام‌سازی/);
});
run("returned without reason is null", () => {
  assert.equal(caseNotice({ review_status: "returned" }), null);
  assert.equal(caseNotice({ review_status: "returned", review_reason: "   " }), null);
});
run("rejected without reason is null", () => {
  assert.equal(caseNotice({ sync_status: "rejected" }), null);
});
run("ordinary report has no notice", () => {
  assert.equal(caseNotice({ review_status: "approved", sync_status: "synced" }), null);
});

console.log(`${pass} assertions passed`);
if (process.exitCode) process.exit(process.exitCode);
console.log("all review-center assertions pass");
