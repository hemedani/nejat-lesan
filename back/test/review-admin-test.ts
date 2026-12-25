/**
 * FR-019/FR-020 — the superadmin surface: archive/restore, exceptional
 * renumbering, numbering template, users, base lists, audit history,
 * annotation, and the archived-report guards on the existing acts.
 */

import "./review_admin_env.ts";
import {
	assert,
	assertEquals,
	assertExists,
	assertRejects,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import {
	assert as structAssert,
	create as structCreate,
	type Document,
	jwt,
	ObjectId,
} from "@deps";
// NOTE: back/mod.ts must be evaluated before @lib (circular-init ordering).
import {
	accident,
	collision_type,
	coreApp,
	equipment_damage,
	getAtcsWithServices,
	incident_report,
	user,
	vehicle_type,
} from "../mod.ts";
import { jwtTokenKey } from "@lib";

let seq = 0;
let managerId: ObjectId;
let ghostId: ObjectId;
let patrolId: ObjectId;
let orgHeadId: ObjectId;
let editorId: ObjectId;
let unitHeadId: ObjectId;

const ADMIN_ACTS = [
	"getAdminUsers",
	"adminSaveUser",
	"getAdminLists",
	"adminSaveListItem",
	"getAdminNumbering",
	"saveAdminNumbering",
	"getAdminArchive",
	"getAdminCaseState",
	"archiveReport",
	"restoreReport",
	"suggestReportNumber",
	"renumberReport",
	"getAdminAudit",
	"annotateAdminAudit",
];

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
	get: Document = { _id: 1 },
) => {
	const headers = new Headers();
	headers.set("token", await makeToken(userId.toString()));
	coreApp.contextFns.addContexts({ Headers: headers } as never);
	const act = getAtcsWithServices().main[schema][actName];
	assertExists(act, `act ${schema}.${actName} is registered`);
	for (const pre of act.preAct ?? []) await pre();
	const details = { set, get };
	const validated = act.validationRunType === "create"
		? structCreate(details as Document, act.validator as never)
		: (structAssert(details as Document, act.validator as never), details);
	return await act.fn({
		service: "main",
		model: schema,
		act: actName,
		details: validated,
	} as never);
};

const adminCall = (
	actName: string,
	set: Document,
	userId: ObjectId = managerId,
) => callAct("incident_report", actName, set, userId, {});

const insertUser = async (level: string) => {
	seq++;
	const firstName = `نام${seq}`;
	const lastName = `خانوادگی${seq}`;
	const id = (await user.insertOne({
		doc: {
			first_name: firstName,
			last_name: lastName,
			mobile: `0916${String(80000000 + seq)}`,
			gender: "Male",
			level,
			is_active: true,
			roles: [],
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
	return { id, firstName, lastName };
};

const seedAccident = async ({
	reportId,
	reviewStatus = "submitted",
	updatedAt = new Date(),
	extraDoc = {},
	reviewHistory,
}: {
	reportId: string;
	reviewStatus?:
		| "submitted"
		| "under_review"
		| "returned"
		| "approved"
		| "completed";
	updatedAt?: Date;
	extraDoc?: Record<string, unknown>;
	reviewHistory?: Array<{
		action:
			| "submitted"
			| "started_review"
			| "returned"
			| "resubmitted"
			| "approved"
			| "completed"
			| "reopened";
		reason?: string;
		action_at: Date;
		reviewer: { _id: ObjectId; first_name: string; last_name: string };
	}>;
}) => {
	seq++;
	const id = (await accident.insertOne({
		doc: {
			seri: seq,
			serial: seq,
			location: { type: "Point", coordinates: [51.4, 35.7] },
			date_of_accident: new Date("2026-05-01T08:00:00.000Z"),
			dead_count: 0,
			has_witness: false,
			news_number: 10,
			officer: "",
			injured_count: 0,
			completion_date: new Date(),
			sync_status: "synced",
			review_status: reviewStatus,
			report_id: reportId,
			incident_type: "accident",
			...(reviewHistory ? { review_history: reviewHistory } : {}),
			createdAt: new Date(),
			updatedAt,
			...extraDoc,
		},
		relations: { officer: { _ids: patrolId } },
		projection: { _id: 1 },
	}))!._id as ObjectId;
	return { id, updatedAt };
};

const seedIncidentReport = async ({
	reportId,
	reviewStatus = "submitted",
	extraDoc = {},
}: {
	reportId: string;
	reviewStatus?:
		| "submitted"
		| "under_review"
		| "returned"
		| "approved"
		| "completed";
	extraDoc?: Record<string, unknown>;
}) => {
	seq++;
	const id = (await incident_report.insertOne({
		doc: {
			form_definition_id: new ObjectId(),
			form_title: `فرم خرابی ${seq}`,
			serial: seq,
			report_id: reportId,
			reported_at: new Date("2026-05-01T09:00:00.000Z"),
			occurred_at: new Date("2026-05-01T09:00:00.000Z"),
			description: "توضیح اولیه",
			sync_status: "synced",
			review_status: reviewStatus,
			location: { type: "Point", coordinates: [51.4, 35.7] },
			createdAt: new Date(),
			updatedAt: new Date(),
			...extraDoc,
		},
		relations: { officer: { _ids: patrolId } },
		projection: { _id: 1 },
	}))!._id as ObjectId;
	return { id };
};

const readAccident = async (id: ObjectId, projection: Document) =>
	await accident.findOne({ filters: { _id: id }, projection }) as
		| Record<string, unknown>
		| null;

const auditEvents = async (
	params: { reportId?: string; source?: string } = {},
) => {
	const result = await adminCall("getAdminAudit", params) as {
		events: Array<Record<string, unknown>>;
	};
	return result.events;
};

Deno.test("review-admin fixtures", async () => {
	for (
		const name of [
			"operation_log",
			"accident",
			"incident_report",
			"user",
			"collision_type",
			"equipment_damage",
			"vehicle_type",
		]
	) {
		await coreApp.odm.getCollection(name).deleteMany({});
	}

	const manager = await insertUser("Manager");
	managerId = manager.id;
	ghostId = (await insertUser("Ghost")).id;
	patrolId = (await insertUser("Patrol")).id;
	orgHeadId = (await insertUser("OrgHead")).id;
	editorId = (await insertUser("Editor")).id;
	unitHeadId = (await insertUser("UnitHead")).id;

	await collision_type.insertOne({
		doc: {
			name: "رگباری",
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	});
	await equipment_damage.insertOne({
		doc: {
			name: "روشنایی",
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	});
	await vehicle_type.insertOne({
		doc: {
			name: "سواری",
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	});
});

Deno.test("admin acts refuse every non-admin level", async () => {
	const sample: Record<string, Document> = {
		getAdminUsers: {},
		adminSaveUser: {
			_id: managerId.toString(),
			first_name: "x",
			level: "Manager",
			is_active: true,
		},
		getAdminLists: {},
		adminSaveListItem: { list: "equipment", label: "x" },
		getAdminNumbering: {},
		saveAdminNumbering: {
			damage: "22",
			crash: "21",
			defect: "32",
			next: 19,
		},
		getAdminArchive: {},
		getAdminCaseState: { _id: new ObjectId().toString() },
		archiveReport: { _id: new ObjectId().toString(), reason: "x" },
		restoreReport: { _id: new ObjectId().toString(), reason: "x" },
		suggestReportNumber: { _id: new ObjectId().toString() },
		renumberReport: {
			_id: new ObjectId().toString(),
			number: "21-20262256099",
			reason: "x",
		},
		getAdminAudit: {},
		annotateAdminAudit: { eventId: "x", note: "x" },
	};
	const nonAdmins = [patrolId, orgHeadId, editorId, unitHeadId];
	for (const actName of ADMIN_ACTS) {
		for (const actor of nonAdmins) {
			await assertRejects(
				() => adminCall(actName, sample[actName], actor),
				Error,
				"You cant do this",
				`${actName} must refuse non-admin`,
			);
		}
	}
	// Ghost passes the gate implicitly.
	const asGhost = await adminCall("getAdminUsers", {}, ghostId);
	assertExists(asGhost);
});

Deno.test("getAdminUsers lists only Manager and Ghost", async () => {
	const result = await adminCall("getAdminUsers", {}) as {
		users: Array<Record<string, unknown>>;
	};
	assertEquals(result.users.length, 2);
	assertEquals(result.users[0]._id, managerId.toString());
	assertEquals(result.users[0].level, "Manager");
	assertEquals(result.users[1]._id, ghostId.toString());
	assertEquals(result.users[1].level, "Ghost");
	assertEquals(result.users[0].is_active, true);
});

Deno.test("adminSaveUser validates and keeps one active per managed role", async () => {
	await assertRejects(
		() =>
			adminCall("adminSaveUser", {
				_id: managerId.toString(),
				first_name: "   ",
				level: "Manager",
				is_active: true,
			}),
		Error,
		"نام کاربر الزامی است.",
	);
	await assertRejects(
		() =>
			adminCall("adminSaveUser", {
				_id: managerId.toString(),
				first_name: "مدیر",
				level: "Patrol",
				is_active: true,
			}),
		Error,
		"نقش کاربر معتبر نیست.",
	);
	await assertRejects(
		() =>
			adminCall("adminSaveUser", {
				_id: patrolId.toString(),
				first_name: "گشت",
				level: "Manager",
				is_active: true,
			}),
		Error,
		"این کاربر در محدوده مدیریت مرکز بررسی نیست.",
	);
	await assertRejects(
		() =>
			adminCall("adminSaveUser", {
				_id: managerId.toString(),
				first_name: "مدیر",
				level: "Manager",
				is_active: false,
			}),
		Error,
		"برای هر نقش دست‌کم یک کاربر فعال لازم است.",
	);
	await assertRejects(
		() =>
			adminCall("adminSaveUser", {
				_id: ghostId.toString(),
				first_name: "کامل",
				level: "Ghost",
				is_active: false,
			}),
		Error,
		"برای هر نقش دست‌کم یک کاربر فعال لازم است.",
	);
	await assertRejects(
		() =>
			adminCall("adminSaveUser", {
				_id: new ObjectId().toString(),
				first_name: "ناموجود",
				level: "Manager",
				is_active: true,
			}),
		Error,
		"کاربر یافت نشد",
	);

	const saved = await adminCall("adminSaveUser", {
		_id: managerId.toString(),
		first_name: "مدیر ارشد",
		last_name: "مرکز بررسی",
		level: "Manager",
		is_active: true,
	}) as { user: Record<string, unknown> };
	assertEquals(saved.user.first_name, "مدیر ارشد");
	assertEquals(saved.user.last_name, "مرکز بررسی");

	const stored = await user.findOne({
		filters: { _id: managerId },
		projection: { first_name: 1, last_name: 1 },
	}) as { first_name?: string; last_name?: string };
	assertEquals(stored.first_name, "مدیر ارشد");

	const events = await auditEvents();
	const userEvent = events.find((event) =>
		event.action === "مدیریت کاربران" &&
		event.entityId === managerId.toString()
	) as Record<string, unknown> | undefined;
	assertExists(userEvent);
	assertEquals(userEvent.entityType, "user");
	const changes = userEvent.changes as Array<Record<string, string>>;
	assertEquals(changes[0].path, "کاربر");
	assert(changes[0].before.includes("نام"), "before label recorded");
	assert(changes[0].after.includes("مدیر ارشد"), "after label recorded");
	assert(changes[0].after.includes("مدیر سامانه"));

	// A second Ghost makes deactivating the first allowed.
	const extraGhost = await insertUser("Ghost");
	await adminCall("adminSaveUser", {
		_id: ghostId.toString(),
		first_name: "دسترسی کامل",
		last_name: "قدیمی",
		level: "Ghost",
		is_active: false,
	});
	const deactivated = await user.findOne({
		filters: { _id: ghostId },
		projection: { is_active: 1 },
	}) as { is_active?: boolean };
	assertEquals(deactivated.is_active, false);
	await adminCall("adminSaveUser", {
		_id: ghostId.toString(),
		first_name: "دسترسی کامل",
		last_name: "فعال",
		level: "Ghost",
		is_active: true,
	});
	// Remove the helper Ghost so later role-count checks stay predictable.
	await coreApp.odm.getCollection("user").deleteOne({
		_id: extraGhost.id,
	});
});

Deno.test("base lists read, validate and persist edits", async () => {
	const lists = await adminCall("getAdminLists", {}) as {
		lists: Record<string, Array<{ _id: string; label: string }>>;
	};
	assertEquals(lists.lists.collision.map((item) => item.label), [
		"رگباری",
	]);
	assertEquals(lists.lists.equipment.map((item) => item.label), [
		"روشنایی",
	]);
	assertEquals(lists.lists.vehicle.map((item) => item.label), ["سواری"]);

	await assertRejects(
		() =>
			adminCall("adminSaveListItem", {
				list: "collision",
				label: "جدید",
			}),
		Error,
		"فهرست نهایی انواع برخورد قابل تغییر نیست.",
	);
	await assertRejects(
		() => adminCall("adminSaveListItem", { list: "other", label: "x" }),
		Error,
		"فهرست پایه نامعتبر است.",
	);
	await assertRejects(
		() => adminCall("adminSaveListItem", { list: "equipment", label: " " }),
		Error,
		"مقدار فهرست الزامی است.",
	);
	await assertRejects(
		() =>
			adminCall("adminSaveListItem", {
				list: "equipment",
				label: " روشنايي ",
			}),
		Error,
		"این مقدار قبلاً در فهرست ثبت شده است.",
	);

	const created = await adminCall("adminSaveListItem", {
		list: "equipment",
		label: "تابلو",
	}) as { item: { _id: string; label: string } };
	assertEquals(created.item.label, "تابلو");
	const storedCreated = await equipment_damage.findOne({
		filters: { _id: new ObjectId(created.item._id) },
		projection: { name: 1 },
	}) as { name?: string };
	assertEquals(storedCreated.name, "تابلو");

	const renamed = await adminCall("adminSaveListItem", {
		list: "equipment",
		_id: created.item._id,
		label: "تابلو راهنمایی",
	}) as { item: { _id: string; label: string } };
	assertEquals(renamed.item.label, "تابلو راهنمایی");
	const storedRenamed = await equipment_damage.findOne({
		filters: { _id: new ObjectId(created.item._id) },
		projection: { name: 1 },
	}) as { name?: string };
	assertEquals(storedRenamed.name, "تابلو راهنمایی");

	await assertRejects(
		() =>
			adminCall("adminSaveListItem", {
				list: "equipment",
				_id: created.item._id,
				label: "روشنایی",
			}),
		Error,
		"این مقدار قبلاً در فهرست ثبت شده است.",
	);
	await assertRejects(
		() =>
			adminCall("adminSaveListItem", {
				list: "equipment",
				_id: new ObjectId().toString(),
				label: "چیز",
			}),
		Error,
		"مقدار فهرست یافت نشد",
	);

	const events = await auditEvents();
	const listEvent = events.find((event) =>
		event.action === "مدیریت فهرست پایه" &&
		event.entityId === "list:equipment"
	) as Record<string, unknown> | undefined;
	assertExists(listEvent);
	assertEquals(listEvent.settings, true);
	const listChanges = listEvent.changes as Array<Record<string, string>>;
	assertEquals(listChanges[0].path, "تجهیزات");
});

Deno.test("numbering template defaults, validation and audit fold", async () => {
	const initial = await adminCall("getAdminNumbering", {}) as {
		numbering: Record<string, unknown>;
	};
	assertEquals(initial.numbering, {
		damage: "22",
		crash: "21",
		defect: "32",
		next: 19,
	});

	await assertRejects(
		() =>
			adminCall("saveAdminNumbering", {
				damage: "2",
				crash: "21",
				defect: "32",
				next: 19,
			}),
		Error,
		"هر پیشوند باید دو رقمی باشد.",
	);
	await assertRejects(
		() =>
			adminCall("saveAdminNumbering", {
				damage: "21",
				crash: "21",
				defect: "32",
				next: 19,
			}),
		Error,
		"پیشوند انواع گزارش باید متمایز باشد.",
	);
	await assertRejects(
		() =>
			adminCall("saveAdminNumbering", {
				damage: "22",
				crash: "21",
				defect: "32",
				next: 0,
			}),
		Error,
		"شماره ترتیبی باید بین ۱ و ۹۹۹۹۹ باشد.",
	);

	const saved = await adminCall("saveAdminNumbering", {
		damage: "۲۳",
		crash: "۲۱",
		defect: "۳۲",
		next: "۲۵",
	}) as { numbering: Record<string, unknown> };
	assertEquals(saved.numbering, {
		damage: "23",
		crash: "21",
		defect: "32",
		next: 25,
	});

	const numberingEvents = (await auditEvents()).filter((event) =>
		event.action === "تنظیم شماره‌گذاری"
	);
	assertEquals(numberingEvents.length, 1);
	assertEquals(numberingEvents[0].settings, true);
	assertEquals(numberingEvents[0].entityId, "numbering");
	const changes = numberingEvents[0].changes as Array<Record<string, string>>;
	assertEquals(changes.map((change) => change.path).sort(), [
		"شماره ترتیبی بعدی",
		"پیشوند تصادف با آسیب",
	].sort());

	// Saving the same values again writes no event.
	await adminCall("saveAdminNumbering", {
		damage: "23",
		crash: "21",
		defect: "32",
		next: 25,
	});
	assertEquals(
		(await auditEvents()).filter((event) =>
			event.action === "تنظیم شماره‌گذاری"
		).length,
		1,
	);

	// Restore the seed numbering for the suggestion/renumber tests.
	await adminCall("saveAdminNumbering", {
		damage: "22",
		crash: "21",
		defect: "32",
		next: 19,
	});
});

let archivedReportId: ObjectId;
let archivedReportUpdatedAt: Date;

Deno.test("archive and restore lifecycle with mandatory reason", async () => {
	const seeded = await seedAccident({
		reportId: "21-20262256019",
		reviewStatus: "submitted",
	});
	archivedReportId = seeded.id;
	archivedReportUpdatedAt = seeded.updatedAt;

	const before = await adminCall("getAdminCaseState", {
		_id: seeded.id.toString(),
		source: "accident",
	}) as Record<string, unknown>;
	assertEquals(before.archived, false);
	assertEquals(before.archive, null);

	await assertRejects(
		() =>
			adminCall("archiveReport", {
				_id: seeded.id.toString(),
				source: "accident",
				reason: "  ",
			}),
		Error,
		"ثبت دلیل الزامی است.",
	);

	const archived = await adminCall("archiveReport", {
		_id: seeded.id.toString(),
		source: "accident",
		reason: "گزارش تکراری است",
	}) as Record<string, unknown>;
	assertEquals(archived.archived, true);
	assertEquals(archived.reason, "گزارش تکراری است");
	assertEquals(archived.by, "مدیر ارشد مرکز بررسی");
	assert(typeof archived.at === "string" && archived.at.length > 0);

	await assertRejects(
		() =>
			adminCall("archiveReport", {
				_id: seeded.id.toString(),
				source: "accident",
				reason: "دوباره",
			}),
		Error,
		"این گزارش پیش‌تر بایگانی‌شده است.",
	);

	const state = await adminCall("getAdminCaseState", {
		_id: seeded.id.toString(),
		source: "accident",
	}) as Record<string, unknown>;
	assertEquals(state.archived, true);
	assertEquals(state.archive, {
		reason: "گزارش تکراری است",
		by: "مدیر ارشد مرکز بررسی",
		at: archived.at,
	});

	const archiveList = await adminCall("getAdminArchive", {}) as {
		reports: Array<Record<string, unknown>>;
	};
	const row = archiveList.reports.find((item) =>
		item._id === seeded.id.toString()
	);
	assertExists(row);
	assertEquals(row.source, "accident");
	assertEquals(row.report_id, "21-20262256019");
	assertEquals(row.group_title, "تصادف");
	assertEquals(row.review_status, "submitted");
	assertEquals(row.reason, "گزارش تکراری است");
	assertEquals(row.by, "مدیر ارشد مرکز بررسی");

	const doc = await readAccident(seeded.id, { _id: 1, report_id: 1 });
	assertExists(doc, "archive never deletes the report document");

	const caseEvents = await auditEvents({
		reportId: seeded.id.toString(),
		source: "accident",
	});
	const archiveEvent = caseEvents.find((event) =>
		event.action === "حذف منطقی گزارش"
	) as Record<string, unknown> | undefined;
	assertExists(archiveEvent);
	assertEquals(archiveEvent.note, "گزارش تکراری است");
	assertEquals(archiveEvent.reportNumber, "21-20262256019");
	assertEquals(archiveEvent.user, "مدیر ارشد مرکز بررسی");
	assertEquals(archiveEvent.settings, false);
	assertEquals(archiveEvent.changes, [
		{ path: "hidden", before: "فعال", after: "بایگانی‌شده" },
	]);

	await assertRejects(
		() =>
			adminCall("restoreReport", {
				_id: seeded.id.toString(),
				source: "accident",
				reason: "",
			}),
		Error,
		"ثبت دلیل الزامی است.",
	);
	const restored = await adminCall("restoreReport", {
		_id: seeded.id.toString(),
		source: "accident",
		reason: "بازیابی اشتباه",
	}) as Record<string, unknown>;
	assertEquals(restored.archived, false);
	assertEquals(restored.reason, "بازیابی اشتباه");

	await assertRejects(
		() =>
			adminCall("restoreReport", {
				_id: seeded.id.toString(),
				source: "accident",
				reason: "دوباره",
			}),
		Error,
		"این گزارش بایگانی‌شده نیست.",
	);

	const afterRestore = await adminCall("getAdminCaseState", {
		_id: seeded.id.toString(),
		source: "accident",
	}) as Record<string, unknown>;
	assertEquals(afterRestore.archived, false);
	assertEquals(afterRestore.archive, null);

	const archiveListAfter = await adminCall("getAdminArchive", {}) as {
		reports: Array<Record<string, unknown>>;
	};
	assert(
		!archiveListAfter.reports.some((item) =>
			item._id === seeded.id.toString()
		),
		"restored report leaves the archive list",
	);

	const eventsAfter = await auditEvents({
		reportId: seeded.id.toString(),
		source: "accident",
	});
	const restoreEvent = eventsAfter.find((event) =>
		event.action === "بازیابی گزارش"
	) as Record<string, unknown> | undefined;
	assertExists(restoreEvent);
	assertEquals(restoreEvent.changes, [
		{ path: "hidden", before: "بایگانی‌شده", after: "فعال" },
	]);
});

let listArchivedId: ObjectId;
let analysisArchivedId: ObjectId;
let reportArchivedId: ObjectId;
let reviewReportId: ObjectId;

Deno.test("archived reports leave list, stats, analysis and are guarded", async () => {
	const listReport = await seedAccident({
		reportId: "21-20262256099",
		reviewStatus: "under_review",
		extraDoc: { kilometer: 12 },
	});
	listArchivedId = listReport.id;
	const analysisReport = await seedAccident({
		reportId: "22-20262256001",
		reviewStatus: "approved",
	});
	analysisArchivedId = analysisReport.id;
	const report = await seedIncidentReport({
		reportId: "32-20262256001",
		reviewStatus: "submitted",
	});
	reportArchivedId = report.id;
	reviewReportId = report.id;

	const listBefore = await callAct(
		"incident_report",
		"getOversightList",
		{ page: 1, limit: 100 },
		managerId,
		{},
	) as { total: number; rows: Array<Record<string, unknown>> };
	const analysisBefore = await callAct(
		"incident_report",
		"getOversightAnalysis",
		{ analysis: "count" },
		managerId,
		{},
	) as { total: number };
	const statsBefore = await callAct(
		"incident_report",
		"getOversightStats",
		{},
		managerId,
		{},
	) as { byOfficer: Array<{ total: number }> };
	const statsTotalBefore = statsBefore.byOfficer.reduce(
		(sum, row) => sum + row.total,
		0,
	);
	assertEquals(statsTotalBefore, listBefore.total);
	assert(
		listBefore.rows.some((row) =>
			String(row._id) === listReport.id.toString()
		),
		"active report is listed before archiving",
	);

	for (
		const [id, source] of [
			[listReport.id, "accident"],
			[analysisReport.id, "accident"],
			[report.id, "incident_report"],
		] as Array<[ObjectId, string]>
	) {
		await adminCall("archiveReport", {
			_id: id.toString(),
			source,
			reason: "بایگانی آزمایشی",
		});
	}

	const listAfter = await callAct(
		"incident_report",
		"getOversightList",
		{ page: 1, limit: 100 },
		managerId,
		{},
	) as {
		total: number;
		rows: Array<Record<string, unknown>>;
		statusCounts: Record<string, number>;
	};
	assertEquals(listAfter.total, listBefore.total - 3);
	for (
		const hiddenId of [
			listReport.id,
			analysisReport.id,
			report.id,
		]
	) {
		assert(
			!listAfter.rows.some((row) =>
				String(row._id) === hiddenId.toString()
			),
			`archived ${hiddenId} is excluded from the list`,
		);
	}
	const statusSum = Object.values(listAfter.statusCounts).reduce(
		(sum, value) => sum + value,
		0,
	);
	assertEquals(statusSum, listAfter.total);

	const statsAfter = await callAct(
		"incident_report",
		"getOversightStats",
		{},
		managerId,
		{},
	) as { byOfficer: Array<{ total: number }> };
	const statsTotalAfter = statsAfter.byOfficer.reduce(
		(sum, row) => sum + row.total,
		0,
	);
	assertEquals(statsTotalAfter, listAfter.total);
	assertEquals(statsTotalAfter, statsTotalBefore - 3);

	const analysisAfter = await callAct(
		"incident_report",
		"getOversightAnalysis",
		{ analysis: "count" },
		managerId,
		{},
	) as { total: number };
	assertEquals(analysisAfter.total, analysisBefore.total - 1);

	// Detail: superadmin still reads archived reports; everyone else cannot.
	const asManager = await callAct(
		"accident",
		"get",
		{ _id: listReport.id.toString() },
		managerId,
		{ _id: 1, report_id: 1 },
	) as Array<Record<string, unknown>>;
	assertEquals(asManager.length, 1);
	const asPatrol = await callAct(
		"accident",
		"get",
		{ _id: listReport.id.toString() },
		patrolId,
		{ _id: 1, report_id: 1 },
	) as Array<Record<string, unknown>>;
	assertEquals(asPatrol.length, 0);

	const reportAsManager = await callAct(
		"incident_report",
		"get",
		{ _id: report.id.toString() },
		managerId,
		{ _id: 1, report_id: 1 },
	) as Record<string, unknown>;
	assertEquals(String(reportAsManager._id), report.id.toString());
	await assertRejects(
		() =>
			callAct(
				"incident_report",
				"get",
				{ _id: report.id.toString() },
				patrolId,
				{ _id: 1 },
			),
		Error,
		"گزارش یافت نشد یا دسترسی ندارید",
	);

	// Edit lock.
	const stored = await readAccident(listArchivedId, {
		_id: 1,
		updatedAt: 1,
	}) as { updatedAt?: Date };
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdate", {
				_id: listArchivedId.toString(),
				expectedUpdatedAt: new Date(stored.updatedAt as Date).toISOString(),
				patch: { kilometer: 77 },
			}, managerId),
		Error,
		"این گزارش بایگانی‌شده است و قابل ویرایش نیست.",
	);

	// Transition lock (single and batch).
	await assertRejects(
		() =>
			callAct("incident_report", "reviewReport", {
				reportId: reviewReportId.toString(),
				action: "start_review",
			}, managerId),
		Error,
		"این گزارش بایگانی‌شده است",
	);
	const batch = await callAct("incident_report", "reviewReports", {
		reportIds: [reviewReportId.toString()],
		action: "start_review",
	}, managerId, {}) as {
		results: Array<{ ok: boolean; error?: string }>;
	};
	assertEquals(batch.results[0].ok, false);
	assertEquals(batch.results[0].error, "این گزارش بایگانی‌شده است");

	// Archived reports cannot be renumbered or suggested a number.
	await assertRejects(
		() =>
			adminCall("suggestReportNumber", {
				_id: listArchivedId.toString(),
				source: "accident",
			}),
		Error,
		"گزارش بایگانی‌شده قابل شماره‌گذاری نیست.",
	);
	await assertRejects(
		() =>
			adminCall("renumberReport", {
				_id: listArchivedId.toString(),
				source: "accident",
				number: "21-20262256098",
				reason: "اصلاح",
			}),
		Error,
		"گزارش بایگانی‌شده قابل شماره‌گذاری نیست.",
	);
});

let otherReportId: ObjectId;

Deno.test("renumber suggestion, bump, uniqueness and audit", async () => {
	// The archived reports above stay archived; A1 was restored in the archive
	// test and is the subject here.
	const suggestion = await adminCall("suggestReportNumber", {
		_id: archivedReportId.toString(),
		source: "accident",
	}) as Record<string, unknown>;
	assertEquals(suggestion.current, "21-20262256019");
	assertEquals(suggestion.proposal, "21-20262256020");
	assertEquals(suggestion.sequence, 21);
	assertEquals(suggestion.numbering, {
		damage: "22",
		crash: "21",
		defect: "32",
		next: 19,
	});

	await assertRejects(
		() =>
			adminCall("renumberReport", {
				_id: archivedReportId.toString(),
				source: "accident",
				number: "123",
				reason: "اصلاح",
			}),
		Error,
		"شماره معتبر و دلیل تغییر را وارد کنید.",
	);
	await assertRejects(
		() =>
			adminCall("renumberReport", {
				_id: archivedReportId.toString(),
				source: "accident",
				number: "21-20262256020",
				reason: " ",
			}),
		Error,
		"شماره معتبر و دلیل تغییر را وارد کنید.",
	);
	await assertRejects(
		() =>
			adminCall("renumberReport", {
				_id: archivedReportId.toString(),
				source: "accident",
				number: "21-20262256019",
				reason: "اصلاح",
			}),
		Error,
		"شماره جدید باید متمایز و یکتا باشد.",
	);

	const renamed = await adminCall("renumberReport", {
		_id: archivedReportId.toString(),
		source: "accident",
		number: "۲۱-۲۰۲۶۲۲۵۶۰۲۰",
		reason: "اصلاح استثنایی",
	}) as { number: string; numbering: Record<string, unknown> };
	assertEquals(renamed.number, "21-20262256020");
	assertEquals(renamed.numbering, {
		damage: "22",
		crash: "21",
		defect: "32",
		next: 21,
	});
	const stored = await readAccident(archivedReportId, { report_id: 1 });
	assertEquals(stored?.report_id, "21-20262256020");

	const numbering = await adminCall("getAdminNumbering", {}) as {
		numbering: Record<string, unknown>;
	};
	assertEquals(numbering.numbering.next, 21);

	const events = await auditEvents({
		reportId: archivedReportId.toString(),
		source: "accident",
	});
	const renumberEvent = events.find((event) =>
		event.action === "اصلاح شماره گزارش"
	) as Record<string, unknown> | undefined;
	assertExists(renumberEvent);
	assertEquals(renumberEvent.note, "اصلاح استثنایی");
	assertEquals(renumberEvent.changes, [
		{
			path: "شماره گزارش",
			before: "21-20262256019",
			after: "21-20262256020",
		},
	]);

	const secondSuggestion = await adminCall("suggestReportNumber", {
		_id: archivedReportId.toString(),
		source: "accident",
	}) as Record<string, unknown>;
	assertEquals(secondSuggestion.current, "21-20262256020");
	assertEquals(secondSuggestion.proposal, "21-20262256021");
	assertEquals(secondSuggestion.sequence, 22);

	// A retired number stays retired.
	await assertRejects(
		() =>
			adminCall("renumberReport", {
				_id: archivedReportId.toString(),
				source: "accident",
				number: "21-20262256019",
				reason: "بازگشت",
			}),
		Error,
		"شماره جدید باید متمایز و یکتا باشد.",
	);

	// Another report's number is refused too.
	const other = await seedAccident({
		reportId: "21-20262256050",
		reviewStatus: "submitted",
	});
	otherReportId = other.id;
	await assertRejects(
		() =>
			adminCall("renumberReport", {
				_id: archivedReportId.toString(),
				source: "accident",
				number: "21-20262256050",
				reason: "تکراری",
			}),
		Error,
		"شماره جدید باید متمایز و یکتا باشد.",
	);

	// A number that is not the suggestion leaves the template alone.
	const manual = await adminCall("renumberReport", {
		_id: otherReportId.toString(),
		source: "accident",
		number: "21-20262256051",
		reason: "اصلاح دستی",
	}) as { number: string; numbering: Record<string, unknown> };
	assertEquals(manual.number, "21-20262256051");
	assertEquals(manual.numbering.next, 21);
});

let reviewHistoryReportId: ObjectId;

Deno.test("audit history scope, review synthesis and annotations", async () => {
	const seeded = await seedAccident({
		reportId: "21-20262256077",
		reviewStatus: "under_review",
		reviewHistory: [{
			action: "started_review",
			reason: "بررسی اولیه",
			action_at: new Date("2026-05-02T10:00:00.000Z"),
			reviewer: {
				_id: managerId,
				first_name: "نام1",
				last_name: "خانوادگی1",
			},
		}],
	});
	reviewHistoryReportId = seeded.id;

	const scoped = await auditEvents({
		reportId: seeded.id.toString(),
		source: "accident",
	});
	const reviewEvent = scoped.find((event) =>
		event.id === `${seeded.id}:review:0`
	) as Record<string, unknown> | undefined;
	assertExists(reviewEvent);
	assertEquals(reviewEvent.action, "شروع بررسی");
	assertEquals(reviewEvent.note, "بررسی اولیه");
	assertEquals(reviewEvent.user, "نام1 خانوادگی1");
	assertEquals(reviewEvent.reportId, seeded.id.toString());
	assertEquals(reviewEvent.reportNumber, "21-20262256077");
	assertEquals(reviewEvent.settings, false);
	assert(
		scoped.every((event) => event.reportId === seeded.id.toString()),
		"case scope contains only that report's events",
	);
	assert(
		!scoped.some((event) => event.settings === true),
		"settings events stay out of a case scope",
	);

	const globalEvents = await auditEvents();
	assert(
		globalEvents.some((event) => event.settings === true),
		"global audit includes settings events",
	);
	assert(
		globalEvents.some((event) => event.action === "حذف منطقی گزارش"),
		"global audit includes report events",
	);
	for (let index = 1; index < globalEvents.length; index++) {
		assert(
			new Date(String(globalEvents[index - 1].at)).getTime() >=
				new Date(String(globalEvents[index].at)).getTime(),
			"events are sorted newest first",
		);
	}

	await assertRejects(
		() =>
			adminCall("annotateAdminAudit", {
				eventId: `${seeded.id}:review:0`,
				note: "   ",
				reportId: seeded.id.toString(),
				source: "accident",
			}),
		Error,
		"متن یادداشت الزامی است.",
	);

	const eventId = `${seeded.id}:review:0`;
	await adminCall("annotateAdminAudit", {
		eventId,
		note: "نیاز به پیگیری",
		reportId: seeded.id.toString(),
		source: "accident",
	});

	const afterFirst = await auditEvents({
		reportId: seeded.id.toString(),
		source: "accident",
	});
	const annotatedReview = afterFirst.find((event) =>
		event.id === eventId
	) as Record<string, unknown> | undefined;
	assertEquals(annotatedReview?.annotation, "نیاز به پیگیری");
	const annotationEvent = afterFirst.find((event) =>
		event.action === "یادداشت ممیزی"
	) as Record<string, unknown> | undefined;
	assertExists(annotationEvent);
	assertEquals(annotationEvent.note, "شروع بررسی");
	assertEquals(annotationEvent.changes, [
		{
			path: "یادداشت ممیزی",
			before: "—",
			after: "نیاز به پیگیری",
		},
	]);

	await adminCall("annotateAdminAudit", {
		eventId,
		note: "یادداشت دوم",
		reportId: seeded.id.toString(),
		source: "accident",
	});
	const afterSecond = await auditEvents({
		reportId: seeded.id.toString(),
		source: "accident",
	});
	const secondReview = afterSecond.find((event) =>
		event.id === eventId
	) as Record<string, unknown> | undefined;
	assertEquals(secondReview?.annotation, "یادداشت دوم");
	const secondAnnotation = afterSecond.find((event) =>
		event.action === "یادداشت ممیزی" &&
		(event.changes as Array<Record<string, string>>)[0]?.after ===
			"یادداشت دوم"
	) as Record<string, unknown> | undefined;
	assertExists(secondAnnotation);
	assertEquals(
		(secondAnnotation.changes as Array<Record<string, string>>)[0].before,
		"نیاز به پیگیری",
	);

	// Annotating a log event works too and resolves the report entity.
	const archiveEvents = await auditEvents({
		reportId: archivedReportId.toString(),
		source: "accident",
	});
	const logEvent = archiveEvents.find((event) =>
		event.action === "اصلاح شماره گزارش"
	);
	assertExists(logEvent);
	await adminCall("annotateAdminAudit", {
		eventId: String(logEvent.id),
		note: "یادداشت روی رویداد ثبتی",
	});
	const annotatedLogEvents = await auditEvents({
		reportId: archivedReportId.toString(),
		source: "accident",
	});
	const annotatedLog = annotatedLogEvents.find((event) =>
		event.id === logEvent.id
	) as Record<string, unknown> | undefined;
	assertEquals(annotatedLog?.annotation, "یادداشت روی رویداد ثبتی");
	assert(
		annotatedLogEvents.some((event) =>
			event.action === "یادداشت ممیزی" &&
			event.entityId === archivedReportId.toString()
		),
		"log annotation joins the case scope",
	);
});
