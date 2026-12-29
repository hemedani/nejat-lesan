import "./review_form_answers_env.ts";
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
	air_status,
	collision_type,
	coreApp,
	form_definition,
	getAtcsWithServices,
	incident_report,
	organization,
	user,
} from "../mod.ts";
import { jwtTokenKey } from "@lib";

const RUN = `${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
const FIELD_LOCK =
	"ویرایش فیلدهای گزارش فقط در وضعیت «در حال بررسی» امکان‌پذیر است";
const STALE =
	"گزارش هم‌زمان تغییر کرده است. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.";
const NO_FORM = "این گزارش به فرمی متصل نیست";
const FORM_NOT_FOUND = "فرم این گزارش یافت نشد";
const INVALID_ANSWERS = "پاسخ‌های فرم معتبر نیستند";
const NON_EDITABLE = "این فیلد در ویرایش بررسی قابل تغییر نیست";
const OFFICE_LOCK = "ویرایش مستندات گزارش پس از تکمیل امکان‌پذیر نیست";

let seq = 0;
let managerId: ObjectId;
let patrolId: ObjectId;
let orgId: ObjectId;
let collisionId: ObjectId;
let airId: ObjectId;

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
	get: Document = {},
) => {
	const headers = new Headers();
	headers.set("token", await makeToken(userId.toString()));
	coreApp.contextFns.addContexts({ Headers: headers } as never);
	const act = getAtcsWithServices().main[schema][actName];
	assert(act, `act ${schema}.${actName} is registered`);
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
	} as never) as Record<string, any>;
};

const insertUser = async (level: string) => {
	seq++;
	return (await user.insertOne({
		doc: {
			first_name: `نام${seq}`,
			last_name: `خانوادگی${seq}`,
			mobile: `0917${String(90000000 + seq)}`,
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

const makeDefinition = (overrides: {
	kind?: "accident" | "incident_report";
	org?: ObjectId;
	nodes?: unknown[];
	keyPrefix?: string;
}) => ({
	schemaVersion: 1,
	name: `فرم ${RUN}`,
	pages: [
		{
			key: "page-1",
			title: "صفحه یک",
			order: 1,
			sections: [
				{
					key: "sec-1",
					title: "بخش",
					order: 1,
					nodes: overrides.nodes ?? [
						{
							kind: "field",
							key: "collision",
							type: "reference",
							label: "نوع برخورد",
							order: 1,
							options: {
								kind: "reference",
								model: "collision_type",
							},
							binding: {
								kind: "relation",
								path: "collision_type",
							},
						},
						{
							kind: "field",
							key: "weather",
							type: "multi_select",
							label: "وضعیت هوا",
							order: 2,
							options: { kind: "reference", model: "air_status" },
							binding: {
								kind: "relation",
								path: "air_statuses",
								multi: true,
							},
						},
						{
							kind: "field",
							key: "direction",
							type: "text",
							label: "مسیر",
							order: 3,
							binding: { kind: "pure", path: "travel_direction" },
						},
						{
							kind: "field",
							key: "notes",
							type: "textarea",
							label: "توضیح",
							order: 4,
							requiredWhen: { op: "always" },
						},
						{
							kind: "repeatable",
							key: "vehicles",
							label: "خودروها",
							order: 5,
							children: [
								{
									kind: "field",
									key: "kind",
									type: "text",
									label: "نوع",
									order: 1,
								},
							],
						},
					],
				},
			],
		},
	],
});

const insertDefinition = async (input: {
	kind?: "accident" | "incident_report";
	org?: ObjectId;
	nodes?: unknown[];
	keyPrefix?: string;
}) => {
	seq++;
	const org = input.org ?? await insertOrganization();
	const formId = (await form_definition.insertOne({
		doc: {
			name: `فرم ${RUN}-${seq}`,
			status: "active",
			version: 1,
			form_kind: input.kind ?? "accident",
			definition: makeDefinition(input) as never,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: { organization: { _ids: org } },
		projection: { _id: 1 },
	}))!._id as ObjectId;
	return { formId, org };
};

const insertOrganization = async () => {
	seq++;
	return (await organization.insertOne({
		doc: {
			code: `RFA${RUN}-${seq}`,
			name: `سازمان ${RUN}-${seq}`,
			description: "",
			is_active: true,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
};

const seedAccident = async (input: {
	formId?: ObjectId | null;
	sketchSeries?: string;
	org?: ObjectId | null;
	reviewStatus?: string;
	updatedAt?: Date;
	dynamicAnswers?: Array<Record<string, unknown>>;
	formAnswers?: Record<string, unknown>;
}) => {
	seq++;
	const updatedAt = input.updatedAt ?? new Date(Date.now() - 60_000);
	const id = (await accident.insertOne({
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
			review_status: (input.reviewStatus ?? "under_review") as never,
			...(input.formId !== null && input.formId !== undefined
				? { form_definition_id: input.formId }
				: {}),
			...(input.dynamicAnswers
				? { dynamic_answers: input.dynamicAnswers as never }
				: {}),
			...(input.formAnswers ? { form_answers: input.formAnswers } : {}),
			...(input.sketchSeries
				? { sketch_series: input.sketchSeries }
				: {}),
			createdAt: new Date(),
			updatedAt,
		},
		relations: {
			officer: { _ids: patrolId },
			...(input.org === null
				? {}
				: { organization: { _ids: input.org ?? orgId } }),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
	return { id, updatedAt };
};

const seedIncidentReport = async (input: {
	formId?: ObjectId | null;
	org?: ObjectId;
	reviewStatus?: string;
	updatedAt?: Date;
	dynamicAnswers?: Array<Record<string, unknown>>;
}) => {
	seq++;
	const updatedAt = input.updatedAt ?? new Date(Date.now() - 60_000);
	const id = (await incident_report.insertOne({
		doc: {
			serial: seq,
			report_id: `INC-${RUN}-${seq}`,
			reported_at: new Date(),
			occurred_at: new Date(),
			description: "توضیح اولیه",
			form_title: `فرم ${RUN}-${seq}`,
			sync_status: "synced",
			review_status: (input.reviewStatus ?? "under_review") as never,
			location: { type: "Point", coordinates: [51.4, 35.7] },
			...(input.formId !== null && input.formId !== undefined
				? { form_definition_id: input.formId }
				: {}),
			...(input.dynamicAnswers
				? { dynamic_answers: input.dynamicAnswers as never }
				: {}),
			createdAt: new Date(),
			updatedAt,
		},
		relations: {
			officer: { _ids: patrolId },
			organization: { _ids: input.org ?? orgId },
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
	return { id, updatedAt };
};

const readAccident = async (id: ObjectId, projection: Document) =>
	await accident.findOne({
		filters: { _id: id },
		projection,
	}) as Record<string, any>;

const readIncident = async (id: ObjectId, projection: Document) =>
	await incident_report.findOne({
		filters: { _id: id },
		projection,
	}) as Record<string, any>;

const answerSet = () => ({
	collision: collisionId.toString(),
	weather: [airId.toString()],
	direction: "تهران - قم",
	notes: "یادداشت تازه",
	vehicles: [{ kind: "سواری" }],
});

Deno.test("form-answer fixtures", async () => {
	managerId = await insertUser("Manager");
	patrolId = await insertUser("Patrol");
	orgId = await insertOrganization();
	collisionId = (await collision_type.insertOne({
		doc: {
			name: `برخورد ${RUN}`,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
	airId = (await air_status.insertOne({
		doc: {
			name: `هوا ${RUN}`,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
});

Deno.test("accident.reviewUpdateFormAnswers validates, writes bindings, answers and dynamic rows", async () => {
	const { formId, org } = await insertDefinition({ kind: "accident" });
	const seeded = await seedAccident({
		formId,
		org,
		dynamicAnswers: [
			{
				step_key: "legacy",
				question_key: "legacy.question",
				model_name: "dynamic",
				value: "keep",
			},
			{
				step_key: "p1",
				question_key: "notes",
				model_name: "dynamic",
				value: "old",
			},
			{
				step_key: "p1",
				question_key: "vehicles[0].kind",
				model_name: "dynamic",
				value: "قدیمی",
			},
		],
		formAnswers: { notes: "قدیمی" },
	});
	const answers = answerSet();
	const result = await callAct(
		"accident",
		"reviewUpdateFormAnswers",
		{
			_id: seeded.id.toString(),
			expectedUpdatedAt: seeded.updatedAt.toISOString(),
			answers,
		},
		managerId,
		{
			_id: 1,
			form_answers: 1,
			dynamic_answers: 1,
			travel_direction: 1,
			collision_type: { _id: 1 },
			air_statuses: { _id: 1 },
			updatedAt: 1,
		},
	);
	assertEquals(result.form_answers, answers);
	const stored = await readAccident(seeded.id, {
		_id: 1,
		form_answers: 1,
		dynamic_answers: 1,
		travel_direction: 1,
		collision_type: { _id: 1 },
		air_statuses: { _id: 1 },
		review_status: 1,
		updatedAt: 1,
	});
	assertEquals(stored.form_answers, answers);
	assertEquals(stored.travel_direction, "تهران - قم");
	assertEquals(
		String(stored.collision_type?._id),
		collisionId.toString(),
	);
	assertEquals(
		(stored.air_statuses as Array<{ _id: ObjectId }>).map((r) =>
			String(r._id)
		),
		[airId.toString()],
	);
	const dynamicKeys = (stored.dynamic_answers as Array<
		{ question_key: string; value?: string }
	>).map((row) => row.question_key).sort();
	assertEquals(dynamicKeys, ["legacy.question", "notes", "vehicles[0].kind"]);
	const byKey = Object.fromEntries(
		(stored.dynamic_answers as Array<
			{ question_key: string; value?: string }
		>)
			.map((row) => [row.question_key, row.value]),
	);
	assertEquals(byKey["legacy.question"], "keep");
	assertEquals(byKey.notes, "یادداشت تازه");
	assertEquals(byKey["vehicles[0].kind"], "سواری");
	assertEquals(stored.review_status, "under_review");
	assert(
		(stored.updatedAt as Date).getTime() > seeded.updatedAt.getTime(),
		"updatedAt moved",
	);
});

Deno.test("incident_report.reviewUpdateFormAnswers writes pure bindings and preserves legacy rows", async () => {
	const { formId, org } = await insertDefinition({
		kind: "incident_report",
		nodes: [
			{
				kind: "field",
				key: "desc",
				type: "textarea",
				label: "شرح",
				order: 1,
				requiredWhen: { op: "always" },
				binding: { kind: "pure", path: "description" },
			},
			{
				kind: "field",
				key: "defects",
				type: "multi_select",
				label: "خرابی",
				order: 2,
				options: { kind: "reference", model: "air_status" },
				binding: {
					kind: "relation",
					path: "air_statuses",
					multi: true,
				},
			},
			{
				kind: "field",
				key: "free",
				type: "text",
				label: "آزاد",
				order: 3,
			},
		],
	});
	const seeded = await seedIncidentReport({
		formId,
		org,
		dynamicAnswers: [
			{
				step_key: "legacy",
				question_key: "legacy.key",
				model_name: "dynamic",
				value: "keep",
			},
			{
				step_key: "p1",
				question_key: "free",
				model_name: "dynamic",
				value: "old",
			},
		],
	});
	const answers = {
		desc: "شرح اصلاح‌شده",
		defects: [airId.toString()],
		free: "مقدار تازه",
	};
	const result = await callAct(
		"incident_report",
		"reviewUpdateFormAnswers",
		{
			_id: seeded.id.toString(),
			expectedUpdatedAt: seeded.updatedAt.toISOString(),
			answers,
		},
		managerId,
		{
			_id: 1,
			form_answers: 1,
			dynamic_answers: 1,
			description: 1,
			air_statuses: { _id: 1 },
		},
	);
	assertEquals(result.form_answers, answers);
	const stored = await readIncident(seeded.id, {
		_id: 1,
		form_answers: 1,
		dynamic_answers: 1,
		description: 1,
		air_statuses: { _id: 1 },
	});
	assertEquals(stored.description, "شرح اصلاح‌شده");
	assertEquals(
		(stored.air_statuses as Array<{ _id: ObjectId }>).map((r) =>
			String(r._id)
		),
		[airId.toString()],
	);
	const dynamic = stored.dynamic_answers as Array<
		{ question_key: string; value?: string }
	>;
	assertEquals(
		dynamic.map((row) => row.question_key).sort(),
		["free", "legacy.key"],
	);
	assertEquals(
		dynamic.find((row) => row.question_key === "legacy.key")?.value,
		"keep",
	);
	assertEquals(
		dynamic.find((row) => row.question_key === "free")?.value,
		"مقدار تازه",
	);
});

Deno.test("reviewUpdateFormAnswers enforces validation, locks, locks and data errors", async () => {
	const { formId, org } = await insertDefinition({ kind: "accident" });
	const under = await seedAccident({ formId, org });
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdateFormAnswers", {
				_id: under.id.toString(),
				expectedUpdatedAt: under.updatedAt.toISOString(),
				answers: {},
			}, managerId),
		Error,
		`${INVALID_ANSWERS}: توضیح الزامی است.`,
	);

	const approved = await seedAccident({
		formId,
		org,
		reviewStatus: "approved",
	});
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdateFormAnswers", {
				_id: approved.id.toString(),
				expectedUpdatedAt: approved.updatedAt.toISOString(),
				answers: answerSet(),
			}, managerId),
		Error,
		FIELD_LOCK,
	);

	await assertRejects(
		() =>
			callAct("accident", "reviewUpdateFormAnswers", {
				_id: under.id.toString(),
				expectedUpdatedAt: new Date(under.updatedAt.getTime() - 1000)
					.toISOString(),
				answers: answerSet(),
			}, managerId),
		Error,
		STALE,
	);

	await assertRejects(
		() =>
			callAct("accident", "reviewUpdateFormAnswers", {
				_id: under.id.toString(),
				expectedUpdatedAt: under.updatedAt.toISOString(),
				answers: answerSet(),
			}, patrolId),
		Error,
		"You cant do this",
	);

	const noForm = await seedAccident({ formId: null, org: null });
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdateFormAnswers", {
				_id: noForm.id.toString(),
				expectedUpdatedAt: noForm.updatedAt.toISOString(),
				answers: answerSet(),
			}, managerId),
		Error,
		NO_FORM,
	);

	const missingForm = await seedAccident({ formId: new ObjectId() });
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdateFormAnswers", {
				_id: missingForm.id.toString(),
				expectedUpdatedAt: missingForm.updatedAt.toISOString(),
				answers: answerSet(),
			}, managerId),
		Error,
		FORM_NOT_FOUND,
	);

	const { formId: foreignForm } = await insertDefinition({
		kind: "accident",
	});
	const mismatch = await seedAccident({ formId: foreignForm, org });
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdateFormAnswers", {
				_id: mismatch.id.toString(),
				expectedUpdatedAt: mismatch.updatedAt.toISOString(),
				answers: answerSet(),
			}, managerId),
		Error,
		FORM_NOT_FOUND,
	);

	const { formId: wrongKind, org: wrongOrg } = await insertDefinition({
		kind: "incident_report",
	});
	const wrongKindReport = await seedAccident({
		formId: wrongKind,
		org: wrongOrg,
	});
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdateFormAnswers", {
				_id: wrongKindReport.id.toString(),
				expectedUpdatedAt: wrongKindReport.updatedAt.toISOString(),
				answers: answerSet(),
			}, managerId),
		Error,
		FORM_NOT_FOUND,
	);
});

Deno.test("reviewUpdateFormAnswers refuses bindings to non-editable targets", async () => {
	const { formId, org } = await insertDefinition({
		kind: "accident",
		nodes: [
			{
				kind: "field",
				key: "serial",
				type: "text",
				label: "سریال",
				order: 1,
				binding: { kind: "pure", path: "report_id" },
			},
		],
	});
	const seeded = await seedAccident({ formId, org });
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdateFormAnswers", {
				_id: seeded.id.toString(),
				expectedUpdatedAt: seeded.updatedAt.toISOString(),
				answers: { serial: "X-1" },
			}, managerId),
		Error,
		NON_EDITABLE,
	);
});

Deno.test("reviewUpdate normalizes sketch fields and stores office notes", async () => {
	const { org } = await insertDefinition({ kind: "accident" });
	const seeded = await seedAccident({
		org,
		reviewStatus: "approved",
		sketchSeries: "1",
	});
	const result = await callAct(
		"accident",
		"reviewUpdate",
		{
			_id: seeded.id.toString(),
			expectedUpdatedAt: seeded.updatedAt.toISOString(),
			patch: {
				office_notes: "یادداشت دفتر",
				sketch_series: "۱۲۳",
				sketch_serial: "00٤۲",
			},
		},
		managerId,
		{ _id: 1, office_notes: 1, sketch_series: 1, sketch_serial: 1 },
	);
	assertEquals(result.office_notes, "یادداشت دفتر");
	assertEquals(result.sketch_series, "123");
	assertEquals(result.sketch_serial, "0042");

	await assertRejects(
		() =>
			callAct("accident", "reviewUpdate", {
				_id: seeded.id.toString(),
				expectedUpdatedAt: seeded.updatedAt.toISOString(),
				patch: { office_notes: "بازنویسی" },
			}, managerId),
		Error,
		STALE,
	);

	const stored = await readAccident(seeded.id, {
		_id: 1,
		office_notes: 1,
		sketch_series: 1,
		sketch_serial: 1,
		updatedAt: 1,
	});
	await callAct(
		"accident",
		"reviewUpdate",
		{
			_id: seeded.id.toString(),
			expectedUpdatedAt: (stored.updatedAt as Date).toISOString(),
			patch: { sketch_series: null, sketch_serial: "" },
		},
		managerId,
		{ _id: 1, sketch_series: 1, sketch_serial: 1 },
	);
	const cleared = await readAccident(seeded.id, {
		_id: 1,
		sketch_series: 1,
		sketch_serial: 1,
	});
	assertEquals(cleared.sketch_series ?? null, null);
	assertEquals(cleared.sketch_serial ?? null, null);

	const completed = await seedAccident({
		org,
		reviewStatus: "completed",
		updatedAt: new Date(Date.now() - 30_000),
	});
	await assertRejects(
		() =>
			callAct("accident", "reviewUpdate", {
				_id: completed.id.toString(),
				expectedUpdatedAt: completed.updatedAt.toISOString(),
				patch: { office_notes: "ممنوع" },
			}, managerId),
		Error,
		OFFICE_LOCK,
	);

	const incidentSeeded = await seedIncidentReport({
		org,
		reviewStatus: "under_review",
	});
	const incidentResult = await callAct(
		"incident_report",
		"reviewUpdate",
		{
			_id: incidentSeeded.id.toString(),
			expectedUpdatedAt: incidentSeeded.updatedAt.toISOString(),
			patch: { office_notes: "یادداشت گزارش" },
		},
		managerId,
		{ _id: 1, office_notes: 1 },
	);
	assertEquals(incidentResult.office_notes, "یادداشت گزارش");
});

Deno.test("reviewUpdateFormAnswers normalizes legacy option labels before validating", async () => {
	const { formId, org } = await insertDefinition({
		nodes: [
			{
				kind: "field",
				key: "severity",
				type: "choice_group",
				label: "شدت",
				order: 1,
				options: {
					kind: "literal",
					items: [
						{ value: "property", label: "خسارتی" },
						{ value: "injury", label: "جرحی" },
					],
				},
			},
			{
				kind: "field",
				key: "notes",
				type: "textarea",
				label: "توضیح",
				order: 2,
			},
		],
	});
	const seeded = await seedAccident({
		formId,
		org,
		formAnswers: { severity: "خسارتی", notes: "قدیمی" },
	});
	const result = await callAct(
		"accident",
		"reviewUpdateFormAnswers",
		{
			_id: seeded.id.toString(),
			expectedUpdatedAt: seeded.updatedAt.toISOString(),
			answers: { severity: "خسارتی", notes: "یادداشت" },
		},
		managerId,
		{ _id: 1, form_answers: 1, dynamic_answers: 1 },
	);
	assertEquals(result.form_answers, {
		severity: "property",
		notes: "یادداشت",
	});
	const rows = result.dynamic_answers as Array<Record<string, unknown>>;
	const severityRow = rows.find((row) => row.question_key === "severity");
	assertEquals(severityRow?.value, "property");
	assertEquals(severityRow?.answer_name, "خسارتی");
});

Deno.test("reviewUpdateFormAnswers keeps file dynamic rows joinable with readable names", async () => {
	const { formId, org } = await insertDefinition({
		nodes: [
			{
				kind: "field",
				key: "notes",
				type: "textarea",
				label: "توضیح",
				order: 1,
			},
			{
				kind: "field",
				key: "attachments",
				type: "file",
				label: "مستندات",
				order: 2,
			},
		],
	});
	const fileId = new ObjectId().toString();
	const seeded = await seedAccident({
		formId,
		org,
		formAnswers: { notes: "قدیمی", attachments: [fileId] },
		dynamicAnswers: [
			{
				step_key: "p1",
				question_key: "attachments",
				model_name: "dynamic",
				answer_ids: [fileId],
				answer_names: ["doc.jpg"],
			},
		],
	});
	const result = await callAct(
		"accident",
		"reviewUpdateFormAnswers",
		{
			_id: seeded.id.toString(),
			expectedUpdatedAt: seeded.updatedAt.toISOString(),
			answers: { notes: "تازه", attachments: [fileId] },
		},
		managerId,
		{ _id: 1, form_answers: 1, dynamic_answers: 1 },
	);
	const rows = result.dynamic_answers as Array<Record<string, unknown>>;
	const fileRow = rows.find((row) => row.question_key === "attachments");
	assertEquals(fileRow?.answer_ids, [fileId]);
	assertEquals(fileRow?.answer_names, ["doc.jpg"]);
});

Deno.test("reviewUpdateFormAnswers materializes manual reference choices and dedupes on repeat", async () => {
	const tempId = new ObjectId().toString();
	const manualLabel = `برخورد دستی ${RUN}`;
	const { formId, org } = await insertDefinition({
		nodes: [
			{
				kind: "field",
				key: "collision",
				type: "reference",
				label: "نوع برخورد",
				order: 1,
				options: {
					kind: "reference",
					model: "collision_type",
					manualItems: [{ value: tempId, label: manualLabel }],
				},
				binding: { kind: "relation", path: "collision_type" },
			},
		],
	});
	const seeded = await seedAccident({ formId, org });
	const first = await callAct(
		"accident",
		"reviewUpdateFormAnswers",
		{
			_id: seeded.id.toString(),
			expectedUpdatedAt: seeded.updatedAt.toISOString(),
			answers: { collision: tempId },
		},
		managerId,
		{
			_id: 1,
			updatedAt: 1,
			form_answers: 1,
			collision_type: { _id: 1, name: 1 },
		},
	);
	const rows = await collision_type.find({
		filters: { name: manualLabel },
		projection: { _id: 1, name: 1 },
	}).toArray() as Array<{ _id?: ObjectId; name?: string }>;
	assertEquals(rows.length, 1);
	const realId = rows[0]._id!.toString();
	assertEquals(first.form_answers, { collision: realId });
	const stored = await readAccident(seeded.id, {
		_id: 1,
		form_answers: 1,
		collision_type: { _id: 1, name: 1 },
	});
	assertEquals(stored.form_answers, { collision: realId });
	assertEquals(String(stored.collision_type?._id), realId);

	const second = await callAct(
		"accident",
		"reviewUpdateFormAnswers",
		{
			_id: seeded.id.toString(),
			expectedUpdatedAt: (first.updatedAt as Date).toISOString(),
			answers: { collision: tempId },
		},
		managerId,
		{ _id: 1, form_answers: 1 },
	);
	assertEquals(second.form_answers, { collision: realId });
	assertEquals(
		await collision_type.countDocument({ filter: { name: manualLabel } }),
		1,
	);
});

Deno.test("cleanup review form answers database", async () => {
	const client = await new MongoClient(
		Deno.env.get("MONGO_URI") || "mongodb://127.0.0.1:27017/",
	).connect();
	const db = client.db(
		Deno.env.get("DB_NAME") ?? "nejat_review_form_answers_test",
	);
	for (const c of await db.listCollections().toArray()) {
		await db.collection(c.name).drop();
	}
	await client.close();
});
