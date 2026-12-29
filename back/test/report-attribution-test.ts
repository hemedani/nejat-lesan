import "./patrol_ops_env.ts";
import { assertExists, assertEquals, assertRejects } from "https://deno.land/std@0.208.0/testing/asserts.ts";
import { type Document, jwt, ObjectId } from "@deps";
import { assert as structAssert } from "@deps";
import { city, collision_type, coreApp, form_definition, getAtcsWithServices, organization, province, road, unit, user } from "../mod.ts";
import { jwtTokenKey } from "@lib";

const RUN = `${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;

const manualReferenceDefinition = (
	model: string,
	value: string,
	label: string,
	bindingPath?: string,
) => ({
	pages: [{
		key: "page-1",
		title: "صفحه یک",
		order: 1,
		sections: [{
			key: "sec-1",
			title: "بخش",
			order: 1,
			nodes: [{
				kind: "field",
				key: "collisionTypeId",
				type: "reference",
				label: "نوع برخورد",
				order: 1,
				options: {
					kind: "reference",
					model,
					manualItems: [{ value, label }],
				},
				...(bindingPath
					? {
						binding: {
							kind: "relation",
							path: bindingPath,
						},
					}
					: {}),
			}],
		}],
	}],
});
const makeToken = async (userId: string) => await jwt.create({ alg: "HS512", typ: "JWT" }, { _id: userId, exp: jwt.getNumericDate(3600) }, jwtTokenKey);
const runAct = async (schema: string, actName: string, details: { set: Document; get: Document }, userId?: ObjectId) => {
	const headers = new Headers();
	if (userId) headers.set("token", await makeToken(userId.toString()));
	coreApp.contextFns.addContexts({ Headers: headers } as never);
	const act = getAtcsWithServices().main[schema][actName];
	assertExists(act, `act ${schema}.${actName}`);
	for (const pre of act.preAct ?? []) await pre();
	structAssert(details, act.validator as never);
	return await act.fn({ service: "main", model: schema, act: actName, details });
};
let seq = 0;

Deno.test("report add derives attribution and snapshots form provenance", async () => {
	const provinceRow = await province.insertOne({ doc: { name: `استان ${RUN}`, english_name: `P ${RUN}`, population: 100, area: { type: "MultiPolygon", coordinates: [[[[50, 31], [51, 31], [51, 32], [50, 31]]]] }, center_location: { type: "Point", coordinates: [50.5, 31.5] }, createdAt: new Date(), updatedAt: new Date() } as never, projection: { _id: 1 } });
	const provinceId = provinceRow!._id as ObjectId;
	const cityRow = await city.insertOne({ doc: { name: `شهر ${RUN}`, english_name: `C ${RUN}`, population: 100, area: { type: "MultiPolygon", coordinates: [[[[50, 31], [51, 31], [51, 32], [50, 31]]]] }, center_location: { type: "Point", coordinates: [50.5, 31.5] }, createdAt: new Date(), updatedAt: new Date() }, relations: { province: { _ids: provinceId, relatedRelations: { cities: true, center: false } } }, projection: { _id: 1 } });
	const cityId = cityRow!._id as ObjectId;
	const roadRow = await road.insertOne({ doc: { name: `راه ${RUN}`, area: { type: "MultiLineString", coordinates: [[[50, 31], [50.1, 31.1]]] }, createdAt: new Date(), updatedAt: new Date() }, relations: { province: { _ids: provinceId, relatedRelations: { roads: true } }, city: { _ids: cityId, relatedRelations: { roads: true } } }, projection: { _id: 1 } });
	const roadId = roadRow!._id as ObjectId;

	const manager = await user.insertOne({ doc: { first_name: "m", last_name: "t", father_name: "x", mobile: `0913${String(90000000 + seq++)}`, gender: "Male", email: `m_${RUN}@test.local`, address: "x", level: "Manager", is_active: true, failed_login_attempts: 0, settings: { cities: [], provinces: [] }, createdAt: new Date(), updatedAt: new Date() }, projection: { _id: 1 } });
	const managerId = manager!._id as ObjectId;

	const orgRow = await organization.insertOne({ doc: { code: `Z${RUN.slice(-6)}${seq++}`, name: `org ${RUN}`, description: "", is_active: true, createdAt: new Date(), updatedAt: new Date() } as never, relations: { road: { _ids: roadId, relatedRelations: { organization: true } }, province: { _ids: provinceId, relatedRelations: {} }, city: { _ids: cityId, relatedRelations: {} } }, projection: { _id: 1 } });
	const orgId = orgRow!._id as ObjectId;

	const accidentTemp = new ObjectId().toString();
	const accidentManualLabel = `برخورد دستی ${RUN}`;
	const accidentForm = await form_definition.insertOne({ doc: { name: `فرم تصادف ${RUN}`, icon: "car", form_kind: "accident", status: "active", version: 2, schema_version: 1, definition: manualReferenceDefinition("collision_type", accidentTemp, accidentManualLabel, "collision_type"), createdAt: new Date(), updatedAt: new Date() } as never, relations: { organization: { _ids: orgId } }, projection: { _id: 1 } });
	const incidentTemp = new ObjectId().toString();
	const incidentManualLabel = `برخورد دستی رخداد ${RUN}`;
	const incidentForm = await form_definition.insertOne({ doc: { name: `فرم خرابی ${RUN}`, form_kind: "incident_report", status: "active", version: 3, schema_version: 1, definition: manualReferenceDefinition("collision_type", incidentTemp, incidentManualLabel), createdAt: new Date(), updatedAt: new Date() } as never, relations: { organization: { _ids: orgId } }, projection: { _id: 1 } });

	const created = await runAct("accident", "add", { set: { roadId: roadId.toString(), form_definition_id: accidentForm!._id.toString(), form_version: 2, form_answers: { severity: "injury" } }, get: { _id: 1, organization: { _id: 1 }, road: { _id: 1 }, province: { _id: 1 }, city: { _id: 1 }, form_definition_id: 1, form_title: 1, form_icon: 1, form_version: 1, form_answers: 1 } }, managerId);
	assertEquals((created as any).organization._id.toString(), orgId.toString());
	assertEquals((created as any).province._id.toString(), provinceId.toString());
	assertEquals((created as any).city._id.toString(), cityId.toString());
	assertEquals((created as any).form_title, `فرم تصادف ${RUN}`);
	assertEquals((created as any).form_icon, "car");
	assertEquals((created as any).form_version, 2);
	assertEquals((created as any).form_answers, { severity: "injury" });

	await assertRejects(() => runAct("accident", "add", { set: { roadId: roadId.toString(), form_definition_id: incidentForm!._id.toString() }, get: { _id: 1 } }, managerId));

	const patrol = await user.insertOne({ doc: { first_name: "p", last_name: "t", father_name: "x", mobile: `0913${String(91000000 + seq++)}`, gender: "Male", email: `p_${RUN}@test.local`, address: "x", level: "Patrol", is_active: true, failed_login_attempts: 0, settings: { cities: [], provinces: [] }, createdAt: new Date(), updatedAt: new Date() }, projection: { _id: 1 } });
	const patrolId = patrol!._id as ObjectId;
	const unitRow = await unit.insertOne({ doc: { name: `یگان ${RUN}`, createdAt: new Date(), updatedAt: new Date() }, relations: { organization: { _ids: orgId, relatedRelations: { units: true } }, officers: { _ids: [patrolId] } }, projection: { _id: 1 } });

	const incident = await runAct("incident_report", "add", { set: { roadId: roadId.toString(), form_definition_id: incidentForm!._id.toString(), client_report_uuid: `u-${RUN}`, dynamic_answers: [], submitted_from: { app_version: "1.0.0", platform: "android" } }, get: { _id: 1, organization: { _id: 1 }, road: { _id: 1 }, province: { _id: 1 }, city: { _id: 1 }, form_definition_id: 1, form_version: 1 } }, patrolId);
	assertEquals((incident as any).organization._id.toString(), orgId.toString());
	assertEquals((incident as any).province._id.toString(), provinceId.toString());
	assertEquals((incident as any).city._id.toString(), cityId.toString());
	assertEquals((incident as any).form_version, 3);

	const manualAccident = await runAct("accident", "add", { set: { roadId: roadId.toString(), form_definition_id: accidentForm!._id.toString(), form_version: 2, client_report_uuid: `manual-${RUN}`, collisionTypeId: accidentTemp, form_answers: { collisionTypeId: accidentTemp }, dynamic_answers: [{ question_key: "collisionTypeId", model_name: "collision_type", answer_id: accidentTemp }] }, get: { _id: 1, collision_type: { _id: 1, name: 1 }, form_answers: 1, dynamic_answers: 1 } }, managerId);
	const collisionRow = await collision_type.findOne({ filters: { name: accidentManualLabel }, projection: { _id: 1, name: 1 } }) as { _id?: ObjectId; name?: string } | null;
	assertExists(collisionRow);
	const collisionId = collisionRow!._id!.toString();
	assertEquals((manualAccident as any).collision_type._id.toString(), collisionId);
	assertEquals((manualAccident as any).form_answers.collisionTypeId, collisionId);
	assertEquals(String((manualAccident as any).dynamic_answers[0].answer_id), collisionId);

	const manualIncident = await runAct("incident_report", "add", { set: { roadId: roadId.toString(), form_definition_id: incidentForm!._id.toString(), client_report_uuid: `manual-inc-${RUN}`, form_answers: { collisionTypeId: incidentTemp }, dynamic_answers: [{ question_key: "collisionTypeId", model_name: "collision_type", answer_id: incidentTemp }], submitted_from: { app_version: "1.0.0", platform: "android" } }, get: { _id: 1, form_answers: 1, dynamic_answers: 1 } }, patrolId);
	const incidentCollisionRow = await collision_type.findOne({ filters: { name: incidentManualLabel }, projection: { _id: 1, name: 1 } }) as { _id?: ObjectId; name?: string } | null;
	assertExists(incidentCollisionRow);
	const incidentCollisionId = incidentCollisionRow!._id!.toString();
	assertEquals((manualIncident as any).form_answers.collisionTypeId, incidentCollisionId);
	assertEquals(String((manualIncident as any).dynamic_answers[0].answer_id), incidentCollisionId);
});
