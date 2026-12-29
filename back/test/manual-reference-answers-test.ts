import "./patrol_ops_env.ts";
import {
	assert,
	assertEquals,
	assertExists,
	assertRejects,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import { MongoClient, ObjectId } from "@deps";
// NOTE: back/mod.ts must be evaluated before @lib (circular-init ordering).
import { collision_type, organization, user } from "../mod.ts";
import type { FormDefinition } from "@forms";
import {
	collectManualReferenceChoices,
	resolveManualReferences,
} from "../src/shared/manualReferenceAnswers.ts";

const RUN = `${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
const NEW_LABEL = `برخورد تازه ${RUN}`;
const EXISTING_LABEL = `برخورد  موجود ${RUN}`;
const MATCH_EXISTING_LABEL = `برخورد موجود ${RUN}`;
const ARABIC_LABEL = `برخورد جديد ${RUN}`;
const MATCH_ARABIC_LABEL = `برخورد جدید ${RUN}`;

let seq = 0;
let managerId: ObjectId;
let orgId: ObjectId;
let existingId: ObjectId;
let arabicId: ObjectId;

const tempId = () => new ObjectId().toString();

const makeDefinition = (
	model: string,
	manualItems: Array<{ value: string; label: string }>,
): FormDefinition => ({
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
					nodes: [
						{
							kind: "field",
							key: "collisionTypeId",
							type: "reference",
							label: "نوع برخورد",
							order: 1,
							options: {
								kind: "reference",
								model,
								manualItems,
							},
						},
					],
				},
			],
		},
	],
});

const insertUser = async (level: string) => {
	seq++;
	return (await user.insertOne({
		doc: {
			first_name: `نام${seq}`,
			last_name: `خانوادگی${seq}`,
			father_name: "پدر",
			mobile: `0913${String(10000000 + seq)}`,
			gender: "Male",
			email: `manual_ref_${RUN}_${seq}@test.local`,
			address: "تهران",
			level,
			is_active: true,
			failed_login_attempts: 0,
			roles: [],
			settings: { cities: [], provinces: [] },
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
};

const insertOrganization = async () => {
	seq++;
	return (await organization.insertOne({
		doc: {
			code: `MRA${RUN}-${seq}`,
			name: `سازمان ${RUN}-${seq}`,
			description: "",
			is_active: true,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
};

const insertCollisionType = async (name: string) =>
	(await collision_type.insertOne({
		doc: {
			name,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: { registrer: { _ids: managerId } },
		projection: { _id: 1 },
	}))!._id as ObjectId;

const collisionCount = () => collision_type.countDocument({ filter: {} });

Deno.test("manual reference fixtures", async () => {
	managerId = await insertUser("Manager");
	orgId = await insertOrganization();
	assertExists(orgId);
	existingId = await insertCollisionType(EXISTING_LABEL);
	arabicId = await insertCollisionType(ARABIC_LABEL);
});

Deno.test("resolveManualReferences creates missing rows, dedupes by normalized label and rewrites the payload", async () => {
	const tempA = tempId();
	const tempB = tempId();
	const tempC = tempId();
	const definition = makeDefinition("collision_type", [
		{ value: tempA, label: NEW_LABEL },
		{ value: tempB, label: MATCH_EXISTING_LABEL },
		{ value: tempC, label: MATCH_ARABIC_LABEL },
	]);
	const choices = collectManualReferenceChoices(definition);
	assertEquals(choices.size, 3);
	assertEquals(choices.get(tempA), {
		value: tempA,
		model: "collision_type",
		label: NEW_LABEL,
	});

	const beforeCount = await collisionCount();
	const payload = {
		collisionTypeId: tempA,
		form_answers: { collisionTypeId: tempA, weather: [tempB, tempC] },
		dynamic_answers: [
			{
				question_key: "collisionTypeId",
				model_name: "collision_type",
				answer_id: tempA,
			},
		],
	};
	const result = await resolveManualReferences({
		definition,
		payload,
		user: { _id: managerId },
	});

	const createdId = result.created[0]?._id ?? "";
	assert(createdId, "one created row id");
	assertEquals(result.created.length, 1);
	assertEquals(result.created[0].model, "collision_type");
	assertEquals(result.created[0].label, NEW_LABEL);
	assertEquals(result.replacements.get(tempA), createdId);
	assertEquals(result.replacements.get(tempB), existingId.toString());
	assertEquals(result.replacements.get(tempC), arabicId.toString());

	assertEquals(result.payload.collisionTypeId, createdId);
	assertEquals(result.payload.form_answers.collisionTypeId, createdId);
	assertEquals(result.payload.form_answers.weather, [
		existingId.toString(),
		arabicId.toString(),
	]);
	assertEquals(result.payload.dynamic_answers[0].answer_id, createdId);

	const createdRow = await collision_type.findOne({
		filters: { _id: new ObjectId(createdId) },
		projection: { _id: 1, name: 1, registrer: { _id: 1 } },
	}) as unknown as {
		_id?: ObjectId;
		name?: string;
		registrer?: { _id?: ObjectId };
	} | null;
	assertExists(createdRow);
	assertEquals(createdRow.name, NEW_LABEL);
	assertEquals(String(createdRow.registrer?._id), managerId.toString());

	assertEquals(await collisionCount(), beforeCount + 1);
	assertEquals(
		await collision_type.countDocument({ filter: { name: NEW_LABEL } }),
		1,
	);
	assertEquals(
		await collision_type.countDocument({
			filter: { name: EXISTING_LABEL },
		}),
		1,
	);
	assertEquals(
		await collision_type.countDocument({ filter: { name: ARABIC_LABEL } }),
		1,
	);

	const tempD = tempId();
	const second = await resolveManualReferences({
		definition: makeDefinition("collision_type", [
			{ value: tempD, label: NEW_LABEL },
		]),
		payload: { collisionTypeId: tempD },
		user: { _id: managerId },
	});
	assertEquals(second.created.length, 0);
	assertEquals(second.replacements.get(tempD), createdId);
	assertEquals(second.payload.collisionTypeId, createdId);
	assertEquals(await collisionCount(), beforeCount + 1);
});

Deno.test("resolveManualReferences leaves payloads without manual values untouched", async () => {
	const tempA = tempId();
	const tempB = tempId();
	const definition = makeDefinition("collision_type", [
		{ value: tempA, label: NEW_LABEL },
		{ value: tempB, label: MATCH_EXISTING_LABEL },
	]);
	const payload = {
		collisionTypeId: existingId.toString(),
		form_answers: { collisionTypeId: existingId.toString(), weather: [] },
		dynamic_answers: [
			{
				question_key: "collisionTypeId",
				model_name: "collision_type",
				answer_id: arabicId.toString(),
			},
		],
	};
	const beforeCount = await collisionCount();
	const result = await resolveManualReferences({
		definition,
		payload,
		user: { _id: managerId },
	});
	assertEquals(result.payload, payload);
	assertEquals(result.replacements.size, 0);
	assertEquals(result.created.length, 0);
	assertEquals(await collisionCount(), beforeCount);
});

Deno.test("resolveManualReferences rejects manual items on unsupported models", async () => {
	const tempCity = tempId();
	const definition = makeDefinition("city", [
		{ value: tempCity, label: "شهر دستی" },
	]);
	await assertRejects(
		() =>
			resolveManualReferences({
				definition,
				payload: { collisionTypeId: tempCity },
				user: { _id: managerId },
			}),
		Error,
		"امکان افزودن گزینه دستی ندارد",
	);
});

Deno.test("cleanup manual reference answers database", async () => {
	const client = await new MongoClient(
		Deno.env.get("MONGO_URI") || "mongodb://127.0.0.1:27017/",
	).connect();
	const db = client.db(
		Deno.env.get("DB_NAME") ?? "nejat_patrol_ops_test",
	);
	for (const c of await db.listCollections().toArray()) {
		await db.collection(c.name).drop();
	}
	await client.close();
});
