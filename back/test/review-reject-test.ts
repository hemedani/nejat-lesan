import "./patrol_ops_env.ts";
import {
	assert,
	assertEquals,
	assertRejects,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import {
	assert as structAssert,
	create as structCreate,
	type Document,
	jwt,
	MongoClient,
	ObjectId,
} from "@deps";
// NOTE: back/mod.ts must be evaluated before @lib (circular-init ordering).
import {
	accident,
	coreApp,
	getAtcsWithServices,
	incident_report,
	user,
} from "../mod.ts";
import { jwtTokenKey } from "@lib";

const RUN = `${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
const SKETCH_REQUIRED = "برای تکمیل گزارش، شماره سری و سریال کروکی الزامی است";

let seq = 0;
let managerId: ObjectId;
let patrolId: ObjectId;

const makeToken = async (userId: string) =>
	await jwt.create(
		{ alg: "HS512", typ: "JWT" },
		{ _id: userId, exp: jwt.getNumericDate(60 * 60) },
		jwtTokenKey,
	);

const callAct = async (
	schema: string,
	actName: string,
	set: Document,
	userId: ObjectId,
) => {
	const headers = new Headers();
	headers.set("token", await makeToken(userId.toString()));
	coreApp.contextFns.addContexts({ Headers: headers } as never);
	const act = getAtcsWithServices().main[schema][actName];
	assert(act, `act ${schema}.${actName} is registered`);
	for (const pre of act.preAct ?? []) await pre();
	const details = { set, get: {} };
	const validated = act.validationRunType === "create"
		? structCreate(details as Document, act.validator as never)
		: (structAssert(details as Document, act.validator as never), details);
	return await act.fn({
		service: "main",
		model: schema,
		act: actName,
		details: validated,
	} as never) as Record<string, any>;
};

const insertUser = async (level: string) => {
	seq++;
	return (await user.insertOne({
		doc: {
			first_name: `نام${seq}`,
			last_name: `خانوادگی${seq}`,
			mobile: `0915${String(90000000 + seq)}`,
			gender: "Male",
			level,
			is_active: true,
			roles: [],
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
};

const seedReport = async (input: {
	reviewStatus?: string;
	reportId?: string;
	officerId?: ObjectId;
	sketch?: { series?: string; serial?: string };
}) => {
	seq++;
	return (await incident_report.insertOne({
		doc: {
			form_definition_id: new ObjectId(),
			form_title: `فرم ${RUN}`,
			serial: seq,
			report_id: input.reportId ?? `INC-${RUN}-${seq}`,
			reported_at: new Date(),
			sync_status: "synced",
			review_status: input.reviewStatus ?? "under_review",
			location: { type: "Point", coordinates: [51.4, 35.7] },
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: { officer: { _ids: input.officerId ?? patrolId } },
		projection: { _id: 1 },
	}))!._id as ObjectId;
};

const seedAccident = async (input: {
	reviewStatus?: string;
	sketch?: { series?: string; serial?: string };
}) => {
	seq++;
	return (await accident.insertOne({
		doc: {
			seri: seq,
			serial: seq,
			location: { type: "Point", coordinates: [51.4, 35.7] },
			date_of_accident: new Date(),
			dead_count: 0,
			has_witness: false,
			news_number: 0,
			injured_count: 0,
			completion_date: new Date(),
			sync_status: "synced",
			review_status: input.reviewStatus ?? "approved",
			...(input.sketch?.series !== undefined
				? { sketch_series: input.sketch.series }
				: {}),
			...(input.sketch?.serial !== undefined
				? { sketch_serial: input.sketch.serial }
				: {}),
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: { officer: { _ids: patrolId } },
		projection: { _id: 1 },
	}))!._id as ObjectId;
};

const readReport = async (id: ObjectId) =>
	await incident_report.findOne({
		filters: { _id: id },
		projection: {
			review_status: 1,
			review_reason: 1,
			review_reject_reason: 1,
			review_duplicate_report_id: 1,
			review_history: 1,
		} as never,
	}) as Record<string, any>;

const readAccident = async (id: ObjectId) =>
	await accident.findOne({
		filters: { _id: id },
		projection: {
			review_status: 1,
			review_history: 1,
			sketch_series: 1,
			sketch_serial: 1,
		} as never,
	}) as Record<string, any>;

const review = (schema: string, set: Document) =>
	callAct(schema, "reviewReport", set, managerId);

const reviewMany = (set: Document) =>
	callAct("incident_report", "reviewReports", set, managerId);

Deno.test("review reject fixtures", async () => {
	managerId = await insertUser("Ghost");
	patrolId = await insertUser("Patrol");
	const { MODULE_KEYS } = await import("../src/app_modules/constants.ts");
	await callAct("app_modules", "setModules", {
		modules: MODULE_KEYS.map((key) => ({ key, enabled: true })),
	}, managerId);
});

Deno.test("reject requires a reason code and note for other", async () => {
	const target = await seedReport({});
	await assertRejects(
		() =>
			review("incident_report", {
				reportId: String(target),
				action: "reject",
			}),
		Error,
		"دلیل رد گزارش را انتخاب کنید",
	);
	await assertRejects(
		() =>
			review("incident_report", {
				reportId: String(target),
				action: "reject",
				rejectCode: "other",
			}),
		Error,
		"برای رد با دلیل «سایر»، ثبت توضیح الزامی است",
	);
});

Deno.test("reject with invalid or out_of_scope stores status, code and history", async () => {
	const invalid = await seedReport({});
	const rejected = await review("incident_report", {
		reportId: String(invalid),
		action: "reject",
		rejectCode: "invalid",
	});
	assertEquals(rejected.review_status, "rejected");
	const stored = await readReport(invalid);
	assertEquals(stored.review_status, "rejected");
	assertEquals(stored.review_reject_reason, "invalid");
	assertEquals(stored.review_reason ?? undefined, undefined);
	const last = stored.review_history.at(-1);
	assertEquals(last.action, "rejected");
	assertEquals(last.reason, "گزارش نامعتبر");

	const scope = await seedReport({});
	await review("incident_report", {
		reportId: String(scope),
		action: "reject",
		rejectCode: "out_of_scope",
		reason: "  خارج از مسیر  ",
	});
	const storedScope = await readReport(scope);
	assertEquals(storedScope.review_reject_reason, "out_of_scope");
	assertEquals(storedScope.review_reason, "خارج از مسیر");
	assertEquals(storedScope.review_history.at(-1).reason, "خارج از مسیر");
});

Deno.test("reject with other requires and stores the note", async () => {
	const target = await seedReport({});
	await review("incident_report", {
		reportId: String(target),
		action: "reject",
		rejectCode: "other",
		reason: "  توضیح تکمیلی  ",
	});
	const stored = await readReport(target);
	assertEquals(stored.review_status, "rejected");
	assertEquals(stored.review_reject_reason, "other");
	assertEquals(stored.review_reason, "توضیح تکمیلی");
	assertEquals(stored.review_history.at(-1).reason, "توضیح تکمیلی");
});

Deno.test("duplicate reject validates the reference inside the review scope", async () => {
	const target = await seedReport({ reportId: `TARGET-${RUN}` });
	await assertRejects(
		() =>
			review("incident_report", {
				reportId: String(target),
				action: "reject",
				rejectCode: "duplicate",
			}),
		Error,
		"شماره پرونده مرجع را وارد کنید",
	);
	await assertRejects(
		() =>
			review("incident_report", {
				reportId: String(target),
				action: "reject",
				rejectCode: "duplicate",
				duplicateReportId: `TARGET-${RUN}`,
			}),
		Error,
		"شماره پرونده مرجع نمی‌تواند همین گزارش باشد",
	);
	await assertRejects(
		() =>
			review("incident_report", {
				reportId: String(target),
				action: "reject",
				rejectCode: "duplicate",
				duplicateReportId: `MISSING-${RUN}`,
			}),
		Error,
		"شماره پرونده مرجع یافت نشد",
	);

	const outsider = await insertUser("Manager");
	const foreignReference = await seedReport({
		reportId: `FOREIGN-${RUN}`,
		officerId: outsider,
	});
	await assertRejects(
		() =>
			review("incident_report", {
				reportId: String(target),
				action: "reject",
				rejectCode: "duplicate",
				duplicateReportId: `FOREIGN-${RUN}`,
			}),
		Error,
		"شماره پرونده مرجع یافت نشد",
	);
	assert(foreignReference, "reference exists outside the manager scope");

	const reference = await seedReport({ reportId: `REF-${RUN}` });
	await review("incident_report", {
		reportId: String(target),
		action: "reject",
		rejectCode: "duplicate",
		duplicateReportId: `REF-${RUN}`,
	});
	const stored = await readReport(target);
	assertEquals(stored.review_status, "rejected");
	assertEquals(stored.review_reject_reason, "duplicate");
	assertEquals(stored.review_duplicate_report_id, `REF-${RUN}`);
	assertEquals(stored.review_history.at(-1).reason, "گزارش تکراری");
	assert(reference, "reference kept");
});

Deno.test("restore moves rejected back to under_review and clears reject data", async () => {
	const target = await seedReport({});
	await review("incident_report", {
		reportId: String(target),
		action: "reject",
		rejectCode: "invalid",
		reason: "نامعتبر",
	});
	const restored = await review("incident_report", {
		reportId: String(target),
		action: "restore",
	});
	assertEquals(restored.review_status, "under_review");
	const stored = await readReport(target);
	assertEquals(stored.review_status, "under_review");
	assertEquals(stored.review_reason ?? undefined, undefined);
	assertEquals(stored.review_reject_reason ?? undefined, undefined);
	assertEquals(stored.review_duplicate_report_id ?? undefined, undefined);
	const last = stored.review_history.at(-1);
	assertEquals(last.action, "restored");
	assertEquals(last.reason ?? undefined, undefined);
});

Deno.test("rejected report only accepts restore", async () => {
	const target = await seedReport({ reviewStatus: "approved" });
	await assertRejects(
		() =>
			review("incident_report", {
				reportId: String(target),
				action: "reject",
				rejectCode: "invalid",
			}),
		Error,
		"تغییر وضعیت گزارش از approved امکان‌پذیر نیست",
	);
	const rejected = await seedReport({ reviewStatus: "rejected" });
	await assertRejects(
		() =>
			review("incident_report", {
				reportId: String(rejected),
				action: "approve",
			}),
		Error,
		"تغییر وضعیت گزارش از rejected امکان‌پذیر نیست",
	);
});

Deno.test("completing an accident requires digit-only sketch fields and stores ASCII", async () => {
	const missing = await seedAccident({});
	await assertRejects(
		() =>
			review("accident", {
				reportId: String(missing),
				action: "complete",
			}),
		Error,
		SKETCH_REQUIRED,
	);
	const invalid = await seedAccident({
		sketch: { series: "12a", serial: "00۴۵" },
	});
	await assertRejects(
		() =>
			review("accident", {
				reportId: String(invalid),
				action: "complete",
			}),
		Error,
		SKETCH_REQUIRED,
	);

	const valid = await seedAccident({
		sketch: { series: "۱۲۳", serial: "00۴۵" },
	});
	const completed = await review("accident", {
		reportId: String(valid),
		action: "complete",
	});
	assertEquals(completed.review_status, "completed");
	const stored = await readAccident(valid);
	assertEquals(stored.review_status, "completed");
	assertEquals(stored.sketch_series, "123");
	assertEquals(stored.sketch_serial, "0045");
});

Deno.test("incident_report completion is not gated on sketch fields", async () => {
	const target = await seedReport({ reviewStatus: "approved" });
	const completed = await review("incident_report", {
		reportId: String(target),
		action: "complete",
	});
	assertEquals(completed.review_status, "completed");
});

Deno.test("batch reject and restore report per-row outcomes", async () => {
	const otherTarget = await seedReport({});
	await assertRejects(
		() =>
			reviewMany({
				reportIds: [String(otherTarget)],
				action: "reject",
				rejectCode: "other",
			}),
		Error,
		"برای رد با دلیل «سایر»، ثبت توضیح الزامی است",
	);

	const first = await seedReport({});
	const second = await seedReport({});
	const rejected = await reviewMany({
		reportIds: [String(first), String(second)],
		action: "reject",
		rejectCode: "invalid",
	});
	assertEquals(rejected.results.map((row: any) => row.ok), [true, true]);
	assertEquals(
		rejected.results.map((row: any) => row.review_status),
		["rejected", "rejected"],
	);

	const third = await seedReport({});
	const restored = await reviewMany({
		reportIds: [String(first), String(third)],
		action: "restore",
	});
	const firstRow = restored.results.find((row: any) =>
		row.reportId === String(first)
	);
	const thirdRow = restored.results.find((row: any) =>
		row.reportId === String(third)
	);
	assert(firstRow?.ok, "the rejected row can be restored");
	assert(!thirdRow?.ok, "the under_review row cannot be restored");
	assert(
		(thirdRow?.error ?? "").includes("under_review"),
		`per-row state refusal: ${thirdRow?.error}`,
	);
	assertEquals(
		await readReport(first).then((r) => r.review_status),
		"under_review",
	);
	assertEquals(
		await readReport(third).then((r) => r.review_status),
		"under_review",
	);
});

Deno.test("batch complete refuses an accident without sketch fields per row", async () => {
	const ready = await seedAccident({
		sketch: { series: "۱۲", serial: "۳۴" },
	});
	const missing = await seedAccident({});
	const result = await reviewMany({
		reportIds: [String(ready), String(missing)],
		action: "complete",
	});
	const readyRow = result.results.find((row: any) =>
		row.reportId === String(ready)
	);
	const missingRow = result.results.find((row: any) =>
		row.reportId === String(missing)
	);
	assert(readyRow?.ok, `valid accident completes: ${readyRow?.error}`);
	assert(!missingRow?.ok, "missing sketch fields fail that row");
	assertEquals(missingRow?.error, SKETCH_REQUIRED);
	assertEquals(
		await readAccident(ready).then((r) => r.review_status),
		"completed",
	);
	assertEquals(
		await readAccident(missing).then((r) => r.review_status),
		"approved",
	);
});

Deno.test("cleanup review reject database", async () => {
	const client = await new MongoClient(
		Deno.env.get("MONGO_URI") || "mongodb://127.0.0.1:27017/",
	).connect();
	const db = client.db(Deno.env.get("DB_NAME") ?? "nejat_patrol_ops_test");
	for (const c of await db.listCollections().toArray()) {
		await db.collection(c.name).drop();
	}
	await client.close();
});
