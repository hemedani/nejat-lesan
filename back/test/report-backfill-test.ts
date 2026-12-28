import "./report_backfill_env.ts";
import {
	assert,
	assertEquals,
	assertRejects,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import {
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
	city,
	collision_type,
	coreApp,
	form_definition,
	getAtcsWithServices,
	getSchemas,
	incident_report,
	incident_severity as incident_severity_model,
	light_status,
	organization,
	position,
	province,
	road,
	type as type_model,
	user,
} from "../mod.ts";
import { jwtTokenKey } from "@lib";
import {
	AIR_STATUS_TABLE,
	COLLISION_TYPE_TABLE,
	combineTehranDateTime,
	DIRECTION_TABLE,
	INCIDENT_SEVERITY_TABLE,
	LIGHT_STATUS_TABLE,
	normalizeBackfillText,
	POSITION_TABLE,
	resolveReferenceAnswer,
	resolveTextAnswer,
	toTehranDateString,
	TYPE_TABLE,
} from "../src/shared/reportBackfillMapping.ts";

const RUN = `${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
const FIXED_TYPE_PROPERTY = "6b099b4b63b0b6afe50a6080";
const FIXED_COLLISION_OFF_ROAD = "6b099b9663b0b6afe50a64aa";
const FIXED_LIGHT_NIGHT = "6b099f2763b0b6afe50a90f9";
const FIXED_WEATHER_FOG = "6b099b6663b0b6afe50a6224";
const FIXED_POSITION_LEFT_MID = "6ac39b9112beab6153552f33";
const FIXED_POSITION_LANE_1 = "6ac39b9112beab6153552f30";
const FIXED_SEVERITY_HIGH = "6ac39b9112beab6153552f29";
const MOJIBAKE_COLLISION = "6b2ee547e573402b375a725a";

Deno.test("form_answers projects as a whole field, not an empty sub-projection", () => {
	const project = (pure: Record<string, any>): Record<string, any> => {
		const out: Record<string, any> = {};
		for (const key in pure) {
			out[key] = pure[key].type === "object"
				? project(pure[key].schema)
				: 1;
		}
		return out;
	};
	const schemas = getSchemas() as Record<string, { pure: Record<string, any> }>;
	for (const name of ["accident", "incident_report"]) {
		const projection = project(schemas[name].pure);
		assertEquals(projection.form_answers, 1, `${name}.form_answers`);
	}
});

const makeToken = async (userId: string) =>
	await jwt.create(
		{ alg: "HS512", typ: "JWT" },
		{ _id: userId, exp: jwt.getNumericDate(60 * 60) },
		jwtTokenKey,
	);

const callBackfill = async (
	set: Record<string, unknown>,
	userId: ObjectId,
) => {
	const headers = new Headers();
	headers.set("token", await makeToken(userId.toString()));
	coreApp.contextFns.addContexts({ Headers: headers } as never);
	const act =
		getAtcsWithServices().main["incident_report"]["backfillReportData"];
	assert(act, "backfillReportData act is registered");
	for (const pre of act.preAct ?? []) await pre();
	const details = { set, get: {} };
	const validated = structCreate(details as Document, act.validator as never);
	return await act.fn({
		service: "main",
		model: "incident_report",
		act: "backfillReportData",
		details: validated,
	} as never) as Record<string, any>;
};

const makeField = (
	key: string,
	type = "text",
	extra: Record<string, unknown> = {},
) => ({
	kind: "field",
	key,
	type,
	label: key,
	order: 1,
	...extra,
});

const makeDefinition = (nodes: unknown[]) => ({
	schemaVersion: 1,
	name: `فرم ${RUN}`,
	pages: [
		{
			key: "page-1",
			title: "صفحه",
			order: 1,
			sections: [
				{ key: "section-1", title: "بخش", order: 1, nodes },
			],
		},
	],
});

Deno.test("backfill mappings resolve labels, slugs and normalised text", () => {
	assertEquals(normalizeBackfillText("  فوتی  در   صحنه "), "فوتی در صحنه");
	assertEquals(normalizeBackfillText("خارج از جاده"), "خارج از جاده");
	assertEquals(
		TYPE_TABLE["خسارتی"],
		FIXED_TYPE_PROPERTY,
	);
	assertEquals(TYPE_TABLE["fatal"], "6b099b4f63b0b6afe50a60d2");
	assertEquals(TYPE_TABLE["injury"], "6b099b4b63b0b6afe50a6089");
	assertEquals(TYPE_TABLE["property"], FIXED_TYPE_PROPERTY);
	assertEquals(COLLISION_TYPE_TABLE["off_road"], FIXED_COLLISION_OFF_ROAD);
	assertEquals(
		COLLISION_TYPE_TABLE["برخورد با وسیله پارک‌شده"],
		"6b099bbe63b0b6afe50a66a4",
	);
	assertEquals(
		COLLISION_TYPE_TABLE["vehicle_vehicle"],
		"6b099b4b63b0b6afe50a6082",
	);
	assertEquals(
		COLLISION_TYPE_TABLE["برخورد با عابر پیاده"],
		"6b099b4f63b0b6afe50a60c0",
	);
	assertEquals(
		COLLISION_TYPE_TABLE["vacation"],
		undefined,
	);
	assert(
		!Object.values(COLLISION_TYPE_TABLE).includes(MOJIBAKE_COLLISION),
		"mojibake duplicate id is never produced",
	);
	assertEquals(LIGHT_STATUS_TABLE["شب بدون روشنایی"], FIXED_LIGHT_NIGHT);
	assertEquals(
		LIGHT_STATUS_TABLE["شب با روشنایی"],
		"6b099b4b63b0b6afe50a6087",
	);
	assertEquals(LIGHT_STATUS_TABLE["lit_night"], "6b099b4b63b0b6afe50a6087");
	assertEquals(LIGHT_STATUS_TABLE["unlit_night"], FIXED_LIGHT_NIGHT);
	assertEquals(AIR_STATUS_TABLE["مه‌آلود"], FIXED_WEATHER_FOG);
	assertEquals(AIR_STATUS_TABLE["fog"], FIXED_WEATHER_FOG);
	assertEquals(AIR_STATUS_TABLE["طوفان شن"], "6b099b5963b0b6afe50a616b");
	assertEquals(POSITION_TABLE["شانه چپ / میانی"], FIXED_POSITION_LEFT_MID);
	assertEquals(POSITION_TABLE["lane_1"], FIXED_POSITION_LANE_1);
	assertEquals(DIRECTION_TABLE["outbound"], "اهواز به بندر امام");
	assertEquals(DIRECTION_TABLE["inbound"], "بندر امام به اهواز");
	assertEquals(
		DIRECTION_TABLE["mahshahr_to_bandar_imam"],
		"ماهشهر به بندر امام",
	);
	assertEquals(
		DIRECTION_TABLE["bandar_imam_to_mahshahr"],
		"بندر امام به ماهشهر",
	);
	assertEquals(INCIDENT_SEVERITY_TABLE["زیاد"], FIXED_SEVERITY_HIGH);
	assertEquals(INCIDENT_SEVERITY_TABLE["کم"], "6ac39b9112beab6153552f27");
});

Deno.test("backfill answer resolution prefers ids, falls back to names and reports unmatched", () => {
	assertEquals(
		resolveReferenceAnswer(
			{
				question_key: "collision",
				answer_id: FIXED_COLLISION_OFF_ROAD,
				value: "واژگونی و سقوط",
			},
			COLLISION_TYPE_TABLE,
			false,
		),
		{ status: "ok", ids: [FIXED_COLLISION_OFF_ROAD] },
	);
	assertEquals(
		resolveReferenceAnswer(
			{
				question_key: "collision",
				answer_id: MOJIBAKE_COLLISION,
				value: "خروج از جاده",
			},
			COLLISION_TYPE_TABLE,
			false,
		),
		{ status: "ok", ids: [FIXED_COLLISION_OFF_ROAD] },
	);
	assertEquals(
		resolveReferenceAnswer(
			{ question_key: "collision", value: "  واژگوني و سقوط " },
			COLLISION_TYPE_TABLE,
			false,
		),
		{ status: "ok", ids: ["6b099b5263b0b6afe50a60fd"] },
	);
	assertEquals(
		resolveReferenceAnswer(
			{ question_key: "weather", value: "صاف" },
			AIR_STATUS_TABLE,
			true,
		),
		{ status: "ok", ids: ["6b099b4b63b0b6afe50a6084"] },
	);
	assertEquals(
		resolveReferenceAnswer(
			{ question_key: "weather", answer_names: ["ابری", "بارانی"] },
			AIR_STATUS_TABLE,
			true,
		),
		{
			status: "ok",
			ids: ["6b099b4b63b0b6afe50a608c", "6b099b4f63b0b6afe50a60da"],
		},
	);
	assertEquals(
		resolveReferenceAnswer(
			{ question_key: "collision", value: "چیز نامعلوم" },
			COLLISION_TYPE_TABLE,
			false,
		),
		{ status: "unmatched", raw: "چیز نامعلوم" },
	);
	assertEquals(
		resolveReferenceAnswer(undefined, COLLISION_TYPE_TABLE, false),
		{ status: "none" },
	);
	assertEquals(
		resolveTextAnswer(
			{ question_key: "direction", value: "mahshahr_to_bandar_imam" },
			DIRECTION_TABLE,
		),
		{ status: "ok", text: "ماهشهر به بندر امام" },
	);
	assertEquals(
		resolveTextAnswer(
			{ question_key: "direction", value: "جای دیگر" },
			DIRECTION_TABLE,
		),
		{ status: "unmatched", raw: "جای دیگر" },
	);
});

Deno.test("toTehranDateString converts instants to Tehran calendar days", () => {
	assertEquals(
		toTehranDateString(new Date("2026-12-22T21:00:00.000Z")),
		"2026-12-23",
	);
	assertEquals(
		toTehranDateString("2026-12-22T21:00:00.000Z"),
		"2026-12-23",
	);
	assertEquals(toTehranDateString("invalid"), undefined);
	assertEquals(toTehranDateString(null), undefined);
});

Deno.test("combineTehranDateTime restores time only for midnight UTC dates", () => {
	assertEquals(
		combineTehranDateTime(new Date("2026-12-25T00:00:00.000Z"), "23:54")
			?.toISOString(),
		"2026-12-25T20:24:00.000Z",
	);
	assertEquals(
		combineTehranDateTime(new Date("2026-12-25T00:00:00.000Z"), "00:00")
			?.toISOString(),
		"2026-12-24T20:30:00.000Z",
	);
	assertEquals(
		combineTehranDateTime(new Date("2026-12-25T13:35:44.581Z"), "23:54"),
		null,
	);
	assertEquals(
		combineTehranDateTime(new Date("2026-12-25T00:00:00.000Z"), "24:00"),
		null,
	);
	assertEquals(
		combineTehranDateTime(new Date("2026-12-25T00:00:00.000Z"), "5:00"),
		null,
	);
	assertEquals(
		combineTehranDateTime(new Date("invalid"), "10:00"),
		null,
	);
});

let managerId: ObjectId;
let orgAId: ObjectId;
let orgBId: ObjectId;
let provinceId: ObjectId;
let cityId: ObjectId;
let roadAId: ObjectId;
let accidentFormId: ObjectId;
let incidentFormId: ObjectId;
let accident1Id: ObjectId;
let accident2Id: ObjectId;
let accident3Id: ObjectId;
let incident1Id: ObjectId;
let incident2Id: ObjectId;
let existingPositionId: ObjectId;
const ACCIDENT1_NOTES = "برخورد در باند رفت";
const ACCIDENT2_NOTES = "واژگونی خودرو";
const INCIDENT1_DESCRIPTION = "خرابی روشنایی در کیلومتر ۱۲";
const INCIDENT2_DESCRIPTION = "شرح قبلی حفظ شود";

const insertUser = async (level: string) => {
	const res = await user.insertOne({
		doc: {
			first_name: `نام${RUN}`,
			last_name: `خانوادگی${RUN}`,
			mobile: `0917${String(Date.now()).slice(-8)}`,
			gender: "Male",
			level,
			is_active: true,
			roles: [],
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	});
	return res!._id as ObjectId;
};

Deno.test("backfill fixtures", async () => {
	managerId = await insertUser("Manager");
	provinceId = (await province.insertOne({
		doc: {
			name: `استان ${RUN}`,
			english_name: `P${RUN}`,
			population: 1,
			area: {
				type: "MultiPolygon",
				coordinates: [[[[48.5, 31.2], [48.7, 31.2], [48.7, 31.4], [
					48.5,
					31.4,
				], [48.5, 31.2]]]],
			},
			center_location: { type: "Point", coordinates: [48.6, 31.3] },
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
	cityId = (await city.insertOne({
		doc: {
			name: `شهر ${RUN}`,
			english_name: `C${RUN}`,
			population: 1,
			area: {
				type: "MultiPolygon",
				coordinates: [[[[48.5, 31.2], [48.7, 31.2], [48.7, 31.4], [
					48.5,
					31.4,
				], [48.5, 31.2]]]],
			},
			center_location: { type: "Point", coordinates: [48.6, 31.3] },
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: { province: { _ids: provinceId } },
		projection: { _id: 1 },
	}))!._id as ObjectId;
	roadAId = (await road.insertOne({
		doc: {
			name: `راه ${RUN}`,
			area: {
				type: "MultiLineString",
				coordinates: [[[48.5, 31.2], [48.7, 31.4]]],
			},
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: {
			province: { _ids: provinceId },
			city: { _ids: cityId },
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
	orgAId = (await organization.insertOne({
		doc: {
			code: `BA${RUN}`,
			name: `سازمان الف ${RUN}`,
			is_active: true,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: {
			province: { _ids: provinceId },
			city: { _ids: cityId },
			road: { _ids: roadAId },
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
	orgBId = (await organization.insertOne({
		doc: {
			code: `BB${RUN}`,
			name: `سازمان ب ${RUN}`,
			is_active: true,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;

	accidentFormId = (await form_definition.insertOne({
		doc: {
			name: `فرم تصادف ${RUN}`,
			status: "active",
			version: 3,
			form_kind: "accident",
			icon: "warning",
			schema_version: 1,
			definition: makeDefinition([
				makeField("severity", "reference", {
					options: { kind: "reference", model: "type" },
				}),
				makeField("incident_coords", "location"),
				makeField("date_of_accident", "date", {
					binding: { kind: "pure", path: "date_of_accident" },
				}),
				makeField("collision", "reference", {
					options: { kind: "reference", model: "collision_type" },
				}),
				makeField("lighting", "reference", {
					options: { kind: "reference", model: "light_status" },
				}),
				makeField("weather", "multi_select", {
					options: { kind: "reference", model: "air_status" },
				}),
				makeField("lane", "reference", {
					options: { kind: "reference", model: "position" },
				}),
				makeField("direction"),
				makeField("hasDamage", "choice_group", {
					options: {
						kind: "literal",
						items: [
							{ value: "yes", label: "بله" },
							{ value: "no", label: "خیر" },
						],
					},
				}),
				makeField("time_of_accident"),
				makeField("notes", "textarea"),
				makeField("finalNotes", "textarea"),
				makeField("attachments", "file"),
				{
					kind: "repeatable",
					key: "vehicles",
					label: "خودروها",
					order: 9,
					children: [
						makeField("vehicleType", "reference", {
							options: {
								kind: "reference",
								model: "vehicle_type",
							},
						}),
						{
							kind: "repeatable",
							key: "driver",
							label: "راننده",
							order: 2,
							children: [makeField("driver_presence")],
						},
					],
				},
			]),
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: { organization: { _ids: orgAId } },
		projection: { _id: 1 },
	}))!._id as ObjectId;

	incidentFormId = (await form_definition.insertOne({
		doc: {
			name: `فرم خرابی ${RUN}`,
			status: "active",
			version: 2,
			form_kind: "incident_report",
			schema_version: 1,
			definition: makeDefinition([
				makeField("description", "textarea"),
				makeField("location", "location"),
				makeField("date_of_accident", "date"),
				makeField("lane", "reference", {
					options: { kind: "reference", model: "position" },
				}),
			]),
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: { organization: { _ids: orgAId } },
		projection: { _id: 1 },
	}))!._id as ObjectId;

	const seedRef = async (model: unknown, id: string, name: string) => {
		const row = (await (model as {
			insertOne: (
				input: Record<string, unknown>,
			) => Promise<{ _id: ObjectId }>;
		}).insertOne({
			doc: {
				_id: new ObjectId(id),
				name,
				createdAt: new Date(),
				updatedAt: new Date(),
			},
			projection: { _id: 1 },
		}))!;
		assertEquals(String(row._id), id, "seeded reference keeps fixed id");
	};
	await seedRef(type_model, FIXED_TYPE_PROPERTY, "خسارتی");
	await seedRef(collision_type, FIXED_COLLISION_OFF_ROAD, "خروج از جاده");
	await seedRef(light_status, FIXED_LIGHT_NIGHT, "شب");
	await seedRef(light_status, "6b099b4b63b0b6afe50a6081", "روز");
	await seedRef(air_status, FIXED_WEATHER_FOG, "مه الود");
	await seedRef(air_status, "6b099b4b63b0b6afe50a6084", "صاف");
	await seedRef(position, FIXED_POSITION_LEFT_MID, "شانه چپ");
	await seedRef(position, FIXED_POSITION_LANE_1, "خط ۱");
	await seedRef(incident_severity_model, FIXED_SEVERITY_HIGH, "زیاد");
	existingPositionId = (await position.insertOne({
		doc: {
			name: "موقعیت موجود",
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;

	accident1Id = (await accident.insertOne({
		doc: {
			seri: 1,
			serial: 1,
			location: { type: "Point", coordinates: [51.4, 35.7] },
			date_of_accident: new Date("2026-12-25T00:00:00.000Z"),
			dead_count: 0,
			has_witness: false,
			news_number: 0,
			injured_count: 0,
			completion_date: new Date(),
			sync_status: "synced",
			review_status: "under_review",
			dynamic_answers: [
				{
					step_key: "s",
					question_key: "severity",
					model_name: "dynamic",
					value: "خسارتی",
				},
				{
					step_key: "s",
					question_key: "collision",
					model_name: "dynamic",
					value: "off_road",
				},
				{
					step_key: "s",
					question_key: "lighting",
					model_name: "dynamic",
					value: "شب بدون روشنایی",
				},
				{
					step_key: "s",
					question_key: "weather",
					model_name: "dynamic",
					value: "مه‌آلود",
				},
				{
					step_key: "s",
					question_key: "lane",
					model_name: "dynamic",
					value: "شانه چپ / میانی",
				},
				{
					step_key: "s",
					question_key: "direction",
					model_name: "dynamic",
					value: "outbound",
				},
				{
					step_key: "s",
					question_key: "hasDamage",
					model_name: "dynamic",
					value: "بله",
				},
				{
					step_key: "s",
					question_key: "time_of_accident",
					model_name: "dynamic",
					value: "23:54",
				},
				{
					step_key: "s",
					question_key: "notes",
					model_name: "dynamic",
					value: ACCIDENT1_NOTES,
				},
				{
					step_key: "s",
					question_key: "vehicles[0].vehicleType",
					model_name: "dynamic",
					value: "سواری",
				},
				{
					step_key: "s",
					question_key: "vehicles[0].driver[0].driver_presence",
					model_name: "dynamic",
					value: "حاضر",
				},
				{
					step_key: "s",
					question_key: "attachments",
					model_name: "file",
					answer_ids: ["f1"],
				},
				{
					step_key: "s",
					question_key: "unknown_legacy",
					model_name: "dynamic",
					value: "x",
				},
			],
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;

	accident2Id = (await accident.insertOne({
		doc: {
			seri: 2,
			serial: 2,
			location: { type: "Point", coordinates: [51.4, 35.7] },
			date_of_accident: new Date("2026-12-25T13:35:44.581Z"),
			dead_count: 0,
			has_witness: false,
			news_number: 0,
			injured_count: 0,
			completion_date: new Date(),
			sync_status: "synced",
			review_status: "under_review",
			travel_direction: "اهواز - بندر امام",
			form_definition_id: accidentFormId,
			form_title: `فرم تصادف ${RUN}`,
			form_icon: "warning",
			form_version: 3,
			dynamic_answers: [
				{
					step_key: "s",
					question_key: "severity",
					model_name: "dynamic",
					value: "نامعلوم",
				},
				{
					step_key: "s",
					question_key: "time_of_accident",
					model_name: "dynamic",
					value: "11:00",
				},
				{
					step_key: "s",
					question_key: "notes",
					model_name: "dynamic",
					value: ACCIDENT2_NOTES,
				},
			],
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: {
			officer: { _ids: managerId },
			organization: { _ids: orgAId },
			road: { _ids: roadAId },
			province: { _ids: provinceId },
			city: { _ids: cityId },
			position: { _ids: existingPositionId },
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;

	accident3Id = (await accident.insertOne({
		doc: {
			seri: 3,
			serial: 3,
			location: { type: "Point", coordinates: [51.4, 35.7] },
			date_of_accident: new Date("2026-12-20T00:00:00.000Z"),
			dead_count: 0,
			has_witness: false,
			news_number: 0,
			injured_count: 0,
			completion_date: new Date(),
			sync_status: "synced",
			review_status: "submitted",
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: {
			organization: { _ids: orgBId },
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;

	incident1Id = (await incident_report.insertOne({
		doc: {
			form_definition_id: incidentFormId,
			form_title: `فرم خرابی ${RUN}`,
			form_version: 2,
			serial: 1,
			report_id: `INC-${RUN}-1`,
			sync_status: "synced",
			review_status: "submitted",
			occurred_at: new Date("2026-12-25T00:00:00.000Z"),
			dynamic_answers: [
				{
					step_key: "s",
					question_key: "severity",
					model_name: "dynamic",
					value: "زیاد",
				},
				{
					step_key: "s",
					question_key: "lighting",
					model_name: "dynamic",
					value: "روز",
				},
				{
					step_key: "s",
					question_key: "weather",
					model_name: "dynamic",
					value: "clear",
				},
				{
					step_key: "s",
					question_key: "lane",
					model_name: "dynamic",
					value: "lane_1",
				},
				{
					step_key: "s",
					question_key: "direction",
					model_name: "dynamic",
					value: "inbound",
				},
				{
					step_key: "s",
					question_key: "description",
					model_name: "dynamic",
					value: INCIDENT1_DESCRIPTION,
				},
				{
					step_key: "s",
					question_key: "time_of_accident",
					model_name: "dynamic",
					value: "05:00",
				},
			],
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: { officer: { _ids: managerId } },
		projection: { _id: 1 },
	}))!._id as ObjectId;

	incident2Id = (await incident_report.insertOne({
		doc: {
			form_definition_id: new ObjectId(),
			form_title: `فرم ناموجود ${RUN}`,
			serial: 2,
			report_id: `INC-${RUN}-2`,
			sync_status: "synced",
			review_status: "submitted",
			description: INCIDENT2_DESCRIPTION,
			occurred_at: new Date("2026-12-22T10:00:00.000Z"),
			dynamic_answers: [
				{
					step_key: "s",
					question_key: "severity",
					model_name: "dynamic",
					value: "خسارتی",
				},
			],
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: {
			officer: { _ids: managerId },
			organization: { _ids: orgAId },
			road: { _ids: roadAId },
			province: { _ids: provinceId },
			city: { _ids: cityId },
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
});

const readAccident = async (
	id: ObjectId,
	projection: Record<string, unknown>,
) => await accident.findOne({ filters: { _id: id }, projection }) as Record<
	string,
	any
>;

const readIncident = async (
	id: ObjectId,
	projection: Record<string, unknown>,
) => await incident_report.findOne({
	filters: { _id: id },
	projection,
}) as Record<string, any>;

const ACCIDENT_READ = {
	_id: 1,
	date_of_accident: 1,
	occurred_at: 1,
	description: 1,
	travel_direction: 1,
	officer_cause_description: 1,
	form_definition_id: 1,
	form_title: 1,
	form_icon: 1,
	form_version: 1,
	form_answers: 1,
	dynamic_answers: 1,
	"organization._id": 1,
	"road._id": 1,
	"province._id": 1,
	"city._id": 1,
	"type._id": 1,
	"collision_type._id": 1,
	"light_status._id": 1,
	"air_statuses._id": 1,
	"position._id": 1,
	"lane._id": 1,
	"incident_severity._id": 1,
};

Deno.test("backfill dryRun maps without writing", async () => {
	const summary = await callBackfill(
		{ dryRun: true, defaultOrganizationId: orgAId.toString() },
		managerId,
	);
	assertEquals(summary.dryRun, true);
	assertEquals(summary.scanned, 5);
	assertEquals(summary.errors, []);
	assertEquals(summary.changed, 3);
	assertEquals(summary.skipped, 2);
	assert(summary.perField.organization >= 2);
	assert(summary.perField.road >= 2);
	assert(summary.perField.province >= 2);
	assert(summary.perField.city >= 2);
	assert(summary.perField.type >= 1);
	assert(summary.perField.collision_type >= 1);
	assert(summary.perField.light_status >= 2);
	assert(summary.perField.air_statuses >= 2);
	assert(summary.perField.position >= 1);
	assert(summary.perField.lane >= 1);
	assert(summary.perField.travel_direction >= 2);
	assert(summary.perField.officer_cause_description >= 2);
	assert(summary.perField.date_time >= 2);
	assert(summary.perField.form_provenance >= 1);
	assert(summary.perField.form_answers >= 3);
	assert(summary.perField.incident_severity >= 1);
	assert(summary.perField.description >= 1);
	assertEquals(summary.unmatchedValues.type["نامعلوم"], 1);
	assertEquals(summary.unmatchedValues.incident_severity["خسارتی"], 1);
	const unresolved = summary.unresolvedGeography as Array<
		{ target: string; id: string; missing: string[] }
	>;
	const unresolvedAccident = unresolved.find((row) =>
		row.id === accident3Id.toString()
	);
	assert(unresolvedAccident, "accident with org-only is unresolved");
	assertEquals(
		unresolvedAccident.missing.slice().sort(),
		["city", "province", "road"],
	);

	const before = await readAccident(accident1Id, ACCIDENT_READ);
	assertEquals(before.organization ?? null, null);
	assertEquals(before.road ?? null, null);
	assertEquals(before.type ?? null, null);
	assertEquals(before.position ?? null, null);
	assertEquals(before.lane ?? null, null);
	assertEquals(before.form_definition_id ?? null, null);
	assertEquals(before.form_answers ?? null, null);
	assertEquals(before.travel_direction, undefined);
	assertEquals(before.officer_cause_description, undefined);
	assertEquals(
		(before.date_of_accident as Date).toISOString(),
		"2026-12-25T00:00:00.000Z",
	);
});

Deno.test("backfill supports reportIds and limit selection", async () => {
	const byIds = await callBackfill(
		{
			dryRun: true,
			reportIds: [accident1Id.toString()],
			defaultOrganizationId: orgAId.toString(),
		},
		managerId,
	);
	assertEquals(byIds.scanned, 1);
	assertEquals(byIds.changed, 1);
	assertEquals(byIds.errors, []);

	const limited = await callBackfill(
		{
			dryRun: true,
			limit: 1,
			defaultOrganizationId: orgAId.toString(),
		},
		managerId,
	);
	assertEquals(limited.scanned, 1);
});

Deno.test("backfill apply fills geography, typed fields, dates, provenance and answers", async () => {
	const summary = await callBackfill(
		{ dryRun: false, defaultOrganizationId: orgAId.toString() },
		managerId,
	);
	assertEquals(summary.dryRun, false);
	assertEquals(summary.scanned, 5);
	assertEquals(summary.errors, []);
	assert(summary.changed >= 3);

	const a1 = await readAccident(accident1Id, ACCIDENT_READ);
	assertEquals(String(a1.organization?._id), orgAId.toString());
	assertEquals(String(a1.road?._id), roadAId.toString());
	assertEquals(String(a1.province?._id), provinceId.toString());
	assertEquals(String(a1.city?._id), cityId.toString());
	assertEquals(String(a1.type?._id), FIXED_TYPE_PROPERTY);
	assertEquals(String(a1.collision_type?._id), FIXED_COLLISION_OFF_ROAD);
	assertEquals(String(a1.light_status?._id), FIXED_LIGHT_NIGHT);
	assertEquals(
		(a1.air_statuses as Array<{ _id: ObjectId }>).map((r) => String(r._id)),
		[FIXED_WEATHER_FOG],
	);
	assertEquals(String(a1.position?._id), FIXED_POSITION_LEFT_MID);
	assertEquals(String(a1.lane?._id), FIXED_POSITION_LEFT_MID);
	assertEquals(a1.travel_direction, "اهواز به بندر امام");
	assertEquals(a1.officer_cause_description, ACCIDENT1_NOTES);
	assertEquals(
		(a1.date_of_accident as Date).toISOString(),
		"2026-12-25T20:24:00.000Z",
	);
	assertEquals(String(a1.form_definition_id), accidentFormId.toString());
	assertEquals(a1.form_title, `فرم تصادف ${RUN}`);
	assertEquals(a1.form_icon, "warning");
	assertEquals(a1.form_version, 3);
	assertEquals(
		(a1.dynamic_answers as unknown[]).length,
		13,
		"raw rows preserved",
	);
	const a1Answers = a1.form_answers as Record<string, any>;
	assertEquals(a1Answers.severity, "خسارتی");
	assertEquals(a1Answers.collision, "off_road");
	assertEquals(a1Answers.direction, "outbound");
	assertEquals(a1Answers.hasDamage, "yes", "literal label normalised to value");
	assertEquals(a1Answers.time_of_accident, "23:54");
	assertEquals(a1Answers.notes, ACCIDENT1_NOTES);
	assertEquals(a1Answers.date_of_accident, "2026-12-25");
	assertEquals(a1Answers.incident_coords, {
		latitude: 35.7,
		longitude: 51.4,
	});
	assertEquals(a1Answers.attachments, ["f1"], "file field rebuilt from ids");
	assertEquals(a1Answers.unknown_legacy, undefined, "unknown row skipped");
	assertEquals(
		a1Answers.vehicles?.[0]?.driver?.[0]?.driver_presence,
		"حاضر",
	);

	const a2 = await readAccident(accident2Id, ACCIDENT_READ);
	assertEquals(String(a2.organization?._id), orgAId.toString());
	assertEquals(a2.travel_direction, "اهواز - بندر امام");
	assertEquals(String(a2.position?._id), existingPositionId.toString());
	assertEquals(String(a2.lane?._id), existingPositionId.toString());
	assertEquals(a2.officer_cause_description, ACCIDENT2_NOTES);
	assertEquals(
		(a2.date_of_accident as Date).toISOString(),
		"2026-12-25T13:35:44.581Z",
		"non-midnight date left untouched",
	);
	assertEquals(a2.type ?? null, null, "unmatched severity writes nothing");
	const a2Answers = a2.form_answers as Record<string, any>;
	assertEquals(a2Answers.severity, "نامعلوم");
	assertEquals(a2Answers.notes, ACCIDENT2_NOTES);
	assertEquals(
		a2.form_title,
		`فرم تصادف ${RUN}`,
		"existing snapshot preserved",
	);
	assertEquals(a2.form_version, 3);

	const a3 = await readAccident(accident3Id, ACCIDENT_READ);
	assertEquals(String(a3.organization?._id), orgBId.toString());
	assertEquals(a3.road ?? null, null);
	assertEquals(a3.province ?? null, null);
	assertEquals(a3.city ?? null, null);
	assertEquals(
		(a3.date_of_accident as Date).toISOString(),
		"2026-12-20T00:00:00.000Z",
	);

	const i1 = await readIncident(incident1Id, ACCIDENT_READ);
	assertEquals(String(i1.organization?._id), orgAId.toString());
	assertEquals(String(i1.road?._id), roadAId.toString());
	assertEquals(String(i1.province?._id), provinceId.toString());
	assertEquals(String(i1.city?._id), cityId.toString());
	assertEquals(String(i1.position?._id), FIXED_POSITION_LANE_1);
	assertEquals(
		String(i1.light_status?._id),
		"6b099b4b63b0b6afe50a6081",
	);
	assertEquals(
		(i1.air_statuses as Array<{ _id: ObjectId }>).map((r) => String(r._id)),
		["6b099b4b63b0b6afe50a6084"],
	);
	assertEquals(String(i1.incident_severity?._id), FIXED_SEVERITY_HIGH);
	assertEquals(i1.travel_direction, "بندر امام به اهواز");
	assertEquals(i1.description, INCIDENT1_DESCRIPTION);
	assertEquals(
		(i1.occurred_at as Date).toISOString(),
		"2026-12-25T01:30:00.000Z",
	);
	const i1Answers = i1.form_answers as Record<string, any>;
	assertEquals(i1Answers.description, INCIDENT1_DESCRIPTION);
	assertEquals(i1Answers.date_of_accident, "2026-12-25");
	assertEquals(i1Answers.lane, "lane_1");
	assertEquals(i1Answers.severity, undefined);

	const i2 = await readIncident(incident2Id, ACCIDENT_READ);
	assertEquals(i2.incident_severity ?? null, null);
	assertEquals(i2.description, INCIDENT2_DESCRIPTION);
	assertEquals(
		(i2.occurred_at as Date).toISOString(),
		"2026-12-22T10:00:00.000Z",
	);
});

Deno.test("backfill rerun is idempotent", async () => {
	const summary = await callBackfill(
		{ dryRun: true, defaultOrganizationId: orgAId.toString() },
		managerId,
	);
	assertEquals(summary.scanned, 5);
	assertEquals(summary.changed, 0);
	assertEquals(summary.skipped, 5);
	assertEquals(summary.errors, []);
});

Deno.test("backfill refuses non-manager roles", async () => {
	const patrolId = await insertUser("Patrol");
	await assertRejects(
		() =>
			callBackfill(
				{ dryRun: true, defaultOrganizationId: orgAId.toString() },
				patrolId,
			),
		Error,
		"You cant do this",
	);
});

Deno.test("backfill restores the form in effect at report creation and rebuilds file rows", async () => {
	const oldFormId = (await form_definition.insertOne({
		doc: {
			name: `فرم قدیمی ${RUN}`,
			status: "archived",
			version: 1,
			form_kind: "accident",
			icon: "car",
			schema_version: 1,
			definition: makeDefinition([
				makeField("notes", "textarea"),
				makeField("attachments", "file"),
			]),
			createdAt: new Date("2020-01-01T00:00:00.000Z"),
			updatedAt: new Date("2020-01-01T00:00:00.000Z"),
		},
		relations: { organization: { _ids: orgAId } },
		projection: { _id: 1 },
	}))!._id as ObjectId;
	const fileId = new ObjectId().toString();
	const legacyId = (await accident.insertOne({
		doc: {
			seri: 99,
			serial: 99,
			location: { type: "Point", coordinates: [51.4, 35.7] },
			date_of_accident: new Date("2024-06-01T08:15:00.000Z"),
			dead_count: 0,
			has_witness: false,
			news_number: 0,
			injured_count: 0,
			completion_date: new Date(),
			sync_status: "synced",
			review_status: "under_review",
			form_definition_id: accidentFormId,
			form_title: `فرم تصادف ${RUN}`,
			form_icon: "warning",
			form_version: 3,
			form_answers: { notes: "قدیمی" },
			dynamic_answers: [
				{
					step_key: "s",
					question_key: "notes",
					model_name: "dynamic",
					value: "یادداشت تاریخی",
				},
				{
					step_key: "s",
					question_key: "attachments",
					model_name: "dynamic",
					answer_ids: [fileId],
					answer_names: ["legacy.jpg"],
				},
			],
			createdAt: new Date("2024-06-01T08:15:00.000Z"),
			updatedAt: new Date("2024-06-01T08:15:00.000Z"),
		},
		relations: {
			officer: { _ids: managerId },
			organization: { _ids: orgAId },
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;

	const summary = await callBackfill(
		{
			dryRun: false,
			reportIds: [legacyId.toString()],
			defaultOrganizationId: orgAId.toString(),
		},
		managerId,
	);
	assertEquals(summary.scanned, 1);
	assertEquals(summary.changed, 1);
	assertEquals(summary.errors, []);
	const stored = await readAccident(legacyId, ACCIDENT_READ);
	assertEquals(String(stored.form_definition_id), oldFormId.toString());
	assertEquals(stored.form_title, `فرم قدیمی ${RUN}`);
	assertEquals(stored.form_version, 1);
	assertEquals(stored.form_icon, "car");
	assertEquals(stored.form_answers, {
		notes: "یادداشت تاریخی",
		attachments: [fileId],
	});

	const rerun = await callBackfill(
		{
			dryRun: true,
			reportIds: [legacyId.toString()],
			defaultOrganizationId: orgAId.toString(),
		},
		managerId,
	);
	assertEquals(rerun.changed, 0);
	assertEquals(rerun.skipped, 1);
});

Deno.test("cleanup report backfill database", async () => {
	const client = await new MongoClient(
		Deno.env.get("MONGO_URI") || "mongodb://127.0.0.1:27017/",
	).connect();
	const db = client.db(
		Deno.env.get("DB_NAME") ?? "nejat_report_backfill_test",
	);
	for (const c of await db.listCollections().toArray()) {
		await db.collection(c.name).drop();
	}
	await client.close();
});
