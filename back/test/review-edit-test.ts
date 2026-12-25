import "./review_edit_env.ts";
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
	file,
	getAtcsWithServices,
	incident_report,
	road_defect,
	user,
} from "../mod.ts";
import { jwtTokenKey } from "@lib";

const RUN = `${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;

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

const FIELD_LOCK =
	"ویرایش فیلدهای گزارش فقط در وضعیت «در حال بررسی» امکان‌پذیر است";
const OFFICE_LOCK = "ویرایش مستندات گزارش پس از تکمیل امکان‌پذیر نیست";
const STALE =
	"گزارش هم‌زمان تغییر کرده است. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.";
const NOT_FOUND = "گزارش یافت نشد یا دسترسی ندارید";
const ATTACHMENT_REFUSED = "فایل انتخاب‌شده یافت نشد یا قابل پیوست نیست";

let seq = 0;
let managerId: ObjectId;
let patrolId: ObjectId;
let otherUserId: ObjectId;

const insertUser = async (level: string) => {
	seq++;
	return (await user.insertOne({
		doc: {
			first_name: `نام${seq}`,
			last_name: `خانوادگی${seq}`,
			mobile: `0916${String(70000000 + seq)}`,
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

const seedFile = async (uploaderId: ObjectId) => {
	seq++;
	return (await file.insertOne({
		doc: {
			name: `photo-${RUN}-${seq}.png`,
			type: "image/png",
			size: 1,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: { uploader: { _ids: uploaderId } },
		projection: { _id: 1 },
	}))!._id as ObjectId;
};

const seedAccident = async ({
	reviewStatus,
	updatedAt = new Date(Date.now() - 60_000),
	attachments = [],
	officerId,
	extraDoc = {},
	relations = {},
}: {
	reviewStatus:
		| "submitted"
		| "under_review"
		| "returned"
		| "approved"
		| "completed";
	updatedAt?: Date;
	attachments?: ObjectId[];
	officerId?: ObjectId | null;
	extraDoc?: Record<string, unknown>;
	relations?: Record<string, unknown>;
}) => {
	seq++;
	const id = (await accident.insertOne({
		doc: {
			seri: seq,
			serial: seq,
			location: { type: "Point", coordinates: [51.4, 35.7] },
			date_of_accident: new Date(),
			dead_count: 0,
			has_witness: false,
			news_number: 10,
			officer: "",
			injured_count: 0,
			completion_date: new Date(),
			sync_status: "synced",
			review_status: reviewStatus,
			createdAt: new Date(),
			updatedAt,
			...extraDoc,
		},
		relations: {
			...(officerId === null ? {} : {
				officer: { _ids: officerId ?? patrolId },
			}),
			...(attachments.length ? { attachments: { _ids: attachments } } : {}),
			...relations,
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
	return { id, updatedAt };
};

const readAccident = async (id: ObjectId, projection: Document) =>
	await accident.findOne({
		filters: { _id: id },
		projection,
	}) as Record<string, unknown>;

const seedIncidentReport = async ({
	reviewStatus,
	updatedAt = new Date(Date.now() - 60_000),
	attachments = [],
	officerId,
	extraDoc = {},
	relations = {},
}: {
	reviewStatus:
		| "submitted"
		| "under_review"
		| "returned"
		| "approved"
		| "completed";
	updatedAt?: Date;
	attachments?: ObjectId[];
	officerId?: ObjectId | null;
	extraDoc?: Record<string, unknown>;
	relations?: Record<string, unknown>;
}) => {
	seq++;
	const formDefinitionId = new ObjectId();
	const id = (await incident_report.insertOne({
		doc: {
			form_definition_id: formDefinitionId,
			form_title: `فرم ${RUN}-${seq}`,
			serial: seq,
			report_id: `INC-${RUN}-${seq}`,
			reported_at: new Date(),
			occurred_at: new Date(),
			description: "توضیح اولیه",
			sync_status: "synced",
			review_status: reviewStatus,
			location: { type: "Point", coordinates: [51.4, 35.7] },
			createdAt: new Date(),
			updatedAt,
			...extraDoc,
		},
		relations: {
			...(officerId === null ? {} : {
				officer: { _ids: officerId ?? patrolId },
			}),
			...(attachments.length ? { attachments: { _ids: attachments } } : {}),
			...relations,
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
	return { id, updatedAt, formDefinitionId };
};

const readReport = async (id: ObjectId, projection: Document) =>
	await incident_report.findOne({
		filters: { _id: id },
		projection,
	}) as Record<string, unknown>;

Deno.test("review-edit fixtures", async () => {
	managerId = await insertUser("Manager");
	patrolId = await insertUser("Patrol");
	otherUserId = await insertUser("Manager");
});

Deno.test("accident.reviewUpdate updates field and keeps review_status", async () => {
	const seeded = await seedAccident({ reviewStatus: "under_review" });
	const result = await callAct("accident", "reviewUpdate", {
		_id: seeded.id.toString(),
		expectedUpdatedAt: seeded.updatedAt.toISOString(),
		patch: {
			location: { type: "Point", coordinates: [51.5, 35.8] },
			kilometer: 45,
			meter: 200,
		},
	}, managerId, {
		_id: 1,
		review_status: 1,
		updatedAt: 1,
		location: 1,
		kilometer: 1,
		meter: 1,
	}) as Record<string, unknown>;
	assertEquals(result.review_status, "under_review");
	assertEquals(result.kilometer, 45);
	assertEquals(result.meter, 200);
	assertEquals((result.location as { coordinates: number[] }).coordinates, [51.5, 35.8]);
	const stored = await readAccident(seeded.id, {
		_id: 1,
		review_status: 1,
		updatedAt: 1,
		kilometer: 1,
	});
	assertEquals(stored.review_status, "under_review");
	assertEquals(stored.kilometer, 45);
	assert(
		(stored.updatedAt as Date).getTime() > seeded.updatedAt.getTime(),
		"updatedAt moved",
	);
});

Deno.test("accident.reviewUpdate refuses field edit outside under_review", async () => {
	for (const reviewStatus of ["returned", "approved", "completed"] as const) {
		const seeded = await seedAccident({ reviewStatus });
		await assertRejects(
			() =>
				callAct("accident", "reviewUpdate", {
					_id: seeded.id.toString(),
					expectedUpdatedAt: seeded.updatedAt.toISOString(),
					patch: { kilometer: 50 },
				}, managerId),
			Error,
			FIELD_LOCK,
		);
		const stored = await readAccident(seeded.id, { _id: 1, kilometer: 1 });
		assertEquals(stored.kilometer, undefined);
	}
});

Deno.test("accident.reviewUpdate allows office attachments while approved and refuses after completed", async () => {
	const attachment = await seedFile(patrolId);
	const approved = await seedAccident({
		reviewStatus: "approved",
		attachments: [attachment],
	});
	await callAct("accident", "reviewUpdate", {
		_id: approved.id.toString(),
		expectedUpdatedAt: approved.updatedAt.toISOString(),
		patch: { attachmentsIds: [] },
	}, managerId);
	const storedApproved = await readAccident(approved.id, {
		_id: 1,
		attachments: { _id: 1 },
	});
	assertEquals((storedApproved.attachments as unknown[]).length, 0);

	const completed = await seedAccident({
		reviewStatus: "completed",
		attachments: [attachment],
	});
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdate", {
				_id: completed.id.toString(),
				expectedUpdatedAt: completed.updatedAt.toISOString(),
				patch: { attachmentsIds: [] },
			}, managerId),
		Error,
		OFFICE_LOCK,
	);
	const storedCompleted = await readAccident(completed.id, {
		_id: 1,
		attachments: { _id: 1 },
	});
	assertEquals((storedCompleted.attachments as unknown[]).length, 1);
});

Deno.test("accident.reviewUpdate refuses stale updatedAt", async () => {
	const seeded = await seedAccident({
		reviewStatus: "under_review",
		extraDoc: { kilometer: 12 },
	});
	const staleDate = new Date(seeded.updatedAt.getTime() - 60_000);
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdate", {
				_id: seeded.id.toString(),
				expectedUpdatedAt: staleDate.toISOString(),
				patch: { kilometer: 99 },
			}, managerId),
		Error,
		STALE,
	);
	const stored = await readAccident(seeded.id, { _id: 1, kilometer: 1 });
	assertEquals(stored.kilometer, 12);
});

Deno.test("accident.reviewUpdate refuses non-editor and foreign scope", async () => {
	const seeded = await seedAccident({ reviewStatus: "under_review" });
	await assertRejects(() =>
		callAct("accident", "reviewUpdate", {
			_id: seeded.id.toString(),
			expectedUpdatedAt: seeded.updatedAt.toISOString(),
			patch: { kilometer: 77 },
		}, patrolId)
	);

	const noOfficer = await seedAccident({
		reviewStatus: "under_review",
		officerId: null,
	});
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdate", {
				_id: noOfficer.id.toString(),
				expectedUpdatedAt: noOfficer.updatedAt.toISOString(),
				patch: { kilometer: 77 },
			}, managerId),
		Error,
		NOT_FOUND,
	);

	const nonPatrol = await seedAccident({
		reviewStatus: "under_review",
		officerId: otherUserId,
	});
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdate", {
				_id: nonPatrol.id.toString(),
				expectedUpdatedAt: nonPatrol.updatedAt.toISOString(),
				patch: { kilometer: 77 },
			}, managerId),
		Error,
		NOT_FOUND,
	);
});

Deno.test("accident.reviewUpdate validates read-only/unknown keys", async () => {
	const seeded = await seedAccident({ reviewStatus: "under_review" });
	const base = {
		_id: seeded.id.toString(),
		expectedUpdatedAt: seeded.updatedAt.toISOString(),
	};
	await assertRejects(() =>
		callAct("accident", "reviewUpdate", {
			...base,
			patch: { serial: 9 },
		}, managerId)
	);
	await assertRejects(() =>
		callAct("accident", "reviewUpdate", {
			...base,
			patch: { officerId: patrolId.toString() },
		}, managerId)
	);
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdate", {
				...base,
				patch: {},
			}, managerId),
		Error,
		"هیچ تغییری برای ذخیره وجود ندارد",
	);
});

Deno.test("accident.reviewUpdate clears fields and relations", async () => {
	const defectId = (await road_defect.insertOne({
		doc: {
			name: `چاله ${RUN}`,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
	const collisionId = (await collision_type.insertOne({
		doc: {
			name: `برخورد ${RUN}`,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
	const seeded = await seedAccident({
		reviewStatus: "under_review",
		extraDoc: { travel_direction: "تهران - قم" },
		relations: {
			road_defects: { _ids: [defectId] },
			collision_type: { _ids: collisionId },
		},
	});
	await callAct("accident", "reviewUpdate", {
		_id: seeded.id.toString(),
		expectedUpdatedAt: seeded.updatedAt.toISOString(),
		patch: {
			travel_direction: null,
			roadDefectsIds: [],
			collisionTypeId: null,
		},
	}, managerId);
	const stored = await readAccident(seeded.id, {
		_id: 1,
		travel_direction: 1,
		road_defects: { _id: 1 },
		collision_type: { _id: 1 },
	});
	assertEquals(stored.travel_direction, undefined);
	assertEquals((stored.road_defects as unknown[]).length, 0);
	const collision = stored.collision_type as { _id?: ObjectId } | undefined;
	assert(!collision?._id, "collision_type relation cleared");
});

Deno.test("accident.reviewUpdate links new upload, preserves existing link and refuses foreign upload", async () => {
	const existingAttachment = await seedFile(patrolId);
	const seeded = await seedAccident({
		reviewStatus: "under_review",
		attachments: [existingAttachment],
	});
	const newUpload = await seedFile(managerId);
	await callAct("accident", "reviewUpdate", {
		_id: seeded.id.toString(),
		expectedUpdatedAt: seeded.updatedAt.toISOString(),
		patch: {
			attachmentsIds: [
				existingAttachment.toString(),
				newUpload.toString(),
			],
		},
	}, managerId);
	const stored = await readAccident(seeded.id, {
		_id: 1,
		attachments: { _id: 1 },
	});
	const ids = (stored.attachments as Array<{ _id: ObjectId }>).map((a) =>
		a._id.toString()
	);
	assert(ids.includes(existingAttachment.toString()), "existing link preserved");
	assert(ids.includes(newUpload.toString()), "new upload linked");
	const existingRow = await file.findOne({
		filters: { _id: existingAttachment },
		projection: { _id: 1 },
	});
	assertExists(existingRow, "existing file row still exists");

	const fresh = await readAccident(seeded.id, { _id: 1, updatedAt: 1 });
	await callAct("accident", "reviewUpdate", {
		_id: seeded.id.toString(),
		expectedUpdatedAt: (fresh.updatedAt as Date).toISOString(),
		patch: { attachmentsIds: [] },
	}, managerId);
	const cleared = await readAccident(seeded.id, {
		_id: 1,
		attachments: { _id: 1 },
	});
	assertEquals((cleared.attachments as unknown[]).length, 0);

	const foreign = await seedFile(otherUserId);
	const clearedFresh = await readAccident(seeded.id, { _id: 1, updatedAt: 1 });
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdate", {
				_id: seeded.id.toString(),
				expectedUpdatedAt: (clearedFresh.updatedAt as Date).toISOString(),
				patch: { attachmentsIds: [foreign.toString()] },
			}, managerId),
		Error,
		ATTACHMENT_REFUSED,
	);

	const staleId = new ObjectId().toString();
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdate", {
				_id: seeded.id.toString(),
				expectedUpdatedAt: (clearedFresh.updatedAt as Date).toISOString(),
				patch: { attachmentsIds: [staleId] },
			}, managerId),
		Error,
		ATTACHMENT_REFUSED,
	);
});

Deno.test("incident_report.reviewUpdate updates description/location and preserves lifecycle fields", async () => {
	const seeded = await seedIncidentReport({ reviewStatus: "under_review" });
	const result = await callAct("incident_report", "reviewUpdate", {
		_id: seeded.id.toString(),
		expectedUpdatedAt: seeded.updatedAt.toISOString(),
		patch: {
			description: "اصلاح",
			location: { type: "Point", coordinates: [51.2, 35.3] },
		},
	}, managerId, {
		_id: 1,
		description: 1,
		location: 1,
		review_status: 1,
		updatedAt: 1,
	}) as Record<string, unknown>;
	assertEquals(result.description, "اصلاح");
	assertEquals(
		(result.location as { coordinates: number[] }).coordinates,
		[51.2, 35.3],
	);
	const stored = await readReport(seeded.id, {
		_id: 1,
		description: 1,
		form_definition_id: 1,
		review_status: 1,
		updatedAt: 1,
	});
	assertEquals(stored.description, "اصلاح");
	assertEquals(
		String(stored.form_definition_id),
		seeded.formDefinitionId.toString(),
	);
	assertEquals(stored.review_status, "under_review");
	assert(
		(stored.updatedAt as Date).getTime() > seeded.updatedAt.getTime(),
		"updatedAt moved",
	);
});

Deno.test("incident_report.reviewUpdate refuses lifecycle and provenance keys at validation", async () => {
	assertExists(
		getAtcsWithServices().main.incident_report.reviewUpdate,
		"act incident_report.reviewUpdate is registered",
	);
	const seeded = await seedIncidentReport({ reviewStatus: "under_review" });
	const base = {
		_id: seeded.id.toString(),
		expectedUpdatedAt: seeded.updatedAt.toISOString(),
	};
	for (
		const patch of [
			{ form_definition_id: new ObjectId().toString() },
			{ review_status: "approved" },
			{ serial: 99 },
			{ form_answers: {} },
		]
	) {
		await assertRejects(() =>
			callAct("incident_report", "reviewUpdate", {
				...base,
				patch,
			}, managerId)
		);
	}
});

Deno.test("incident_report.reviewUpdate enforces field/office locks", async () => {
	for (const reviewStatus of ["returned", "approved", "completed"] as const) {
		const seeded = await seedIncidentReport({ reviewStatus });
		await assertRejects(
			() =>
				callAct("incident_report", "reviewUpdate", {
					_id: seeded.id.toString(),
					expectedUpdatedAt: seeded.updatedAt.toISOString(),
					patch: { description: "ممنوع" },
				}, managerId),
			Error,
			FIELD_LOCK,
		);
		const stored = await readReport(seeded.id, { _id: 1, description: 1 });
		assertEquals(stored.description, "توضیح اولیه");
	}

	const attachment = await seedFile(patrolId);
	const approved = await seedIncidentReport({
		reviewStatus: "approved",
		attachments: [attachment],
	});
	await callAct("incident_report", "reviewUpdate", {
		_id: approved.id.toString(),
		expectedUpdatedAt: approved.updatedAt.toISOString(),
		patch: { attachmentsIds: [] },
	}, managerId);
	const storedApproved = await readReport(approved.id, {
		_id: 1,
		attachments: { _id: 1 },
	});
	assertEquals((storedApproved.attachments as unknown[]).length, 0);

	const completed = await seedIncidentReport({
		reviewStatus: "completed",
		attachments: [attachment],
	});
	await assertRejects(
		() =>
			callAct("incident_report", "reviewUpdate", {
				_id: completed.id.toString(),
				expectedUpdatedAt: completed.updatedAt.toISOString(),
				patch: { attachmentsIds: [] },
			}, managerId),
		Error,
		OFFICE_LOCK,
	);
});

Deno.test("incident_report.reviewUpdate rejects stale expectedUpdatedAt and foreign scope", async () => {
	const seeded = await seedIncidentReport({ reviewStatus: "under_review" });
	await assertRejects(
		() =>
			callAct("incident_report", "reviewUpdate", {
				_id: seeded.id.toString(),
				expectedUpdatedAt: new Date(
					seeded.updatedAt.getTime() - 60_000,
				).toISOString(),
				patch: { description: "قدیمی" },
			}, managerId),
		Error,
		STALE,
	);
	const stored = await readReport(seeded.id, { _id: 1, description: 1 });
	assertEquals(stored.description, "توضیح اولیه");

	const noOfficer = await seedIncidentReport({
		reviewStatus: "under_review",
		officerId: null,
	});
	await assertRejects(
		() =>
			callAct("incident_report", "reviewUpdate", {
				_id: noOfficer.id.toString(),
				expectedUpdatedAt: noOfficer.updatedAt.toISOString(),
				patch: { description: "خارج" },
			}, managerId),
		Error,
		NOT_FOUND,
	);

	const nonPatrol = await seedIncidentReport({
		reviewStatus: "under_review",
		officerId: otherUserId,
	});
	await assertRejects(
		() =>
			callAct("incident_report", "reviewUpdate", {
				_id: nonPatrol.id.toString(),
				expectedUpdatedAt: nonPatrol.updatedAt.toISOString(),
				patch: { description: "خارج" },
			}, managerId),
		Error,
		NOT_FOUND,
	);
});

Deno.test("incident_report.reviewUpdate replaces and clears relations", async () => {
	const defectId = (await road_defect.insertOne({
		doc: {
			name: `چاله گزارش ${RUN}`,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
	const attachment = await seedFile(patrolId);
	const seeded = await seedIncidentReport({
		reviewStatus: "under_review",
		attachments: [attachment],
		extraDoc: { travel_direction: "تهران - کرج" },
	});
	await callAct("incident_report", "reviewUpdate", {
		_id: seeded.id.toString(),
		expectedUpdatedAt: seeded.updatedAt.toISOString(),
		patch: {
			roadDefectsIds: [defectId.toString()],
			attachmentsIds: [],
			travel_direction: null,
		},
	}, managerId);
	const stored = await readReport(seeded.id, {
		_id: 1,
		travel_direction: 1,
		road_defects: { _id: 1 },
		attachments: { _id: 1 },
		updatedAt: 1,
	});
	assertEquals(stored.travel_direction, undefined);
	const defects = stored.road_defects as Array<{ _id: ObjectId }>;
	assert(defects.some((d) => d._id.toString() === defectId.toString()));
	assertEquals((stored.attachments as unknown[]).length, 0);

	await callAct("incident_report", "reviewUpdate", {
		_id: seeded.id.toString(),
		expectedUpdatedAt: (stored.updatedAt as Date).toISOString(),
		patch: { roadDefectsIds: [] },
	}, managerId);
	const cleared = await readReport(seeded.id, {
		_id: 1,
		road_defects: { _id: 1 },
	});
	assertEquals((cleared.road_defects as unknown[]).length, 0);
});

Deno.test("incident_report.reviewUpdate attachment ownership", async () => {
	const existing = await seedFile(patrolId);
	const foreign = await seedFile(otherUserId);
	const seeded = await seedIncidentReport({
		reviewStatus: "under_review",
		attachments: [existing],
	});
	await assertRejects(
		() =>
			callAct("incident_report", "reviewUpdate", {
				_id: seeded.id.toString(),
				expectedUpdatedAt: seeded.updatedAt.toISOString(),
				patch: {
					attachmentsIds: [existing.toString(), foreign.toString()],
				},
			}, managerId),
		Error,
		ATTACHMENT_REFUSED,
	);
	await callAct("incident_report", "reviewUpdate", {
		_id: seeded.id.toString(),
		expectedUpdatedAt: seeded.updatedAt.toISOString(),
		patch: { attachmentsIds: [existing.toString()] },
	}, managerId);
	const stored = await readReport(seeded.id, {
		_id: 1,
		attachments: { _id: 1 },
	});
	const ids = (stored.attachments as Array<{ _id: ObjectId }>).map((row) =>
		row._id.toString()
	);
	assertEquals(ids, [existing.toString()]);
});
