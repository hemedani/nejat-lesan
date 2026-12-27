import "./patrol_ops_env.ts";
import { assert, assertEquals, assertExists, assertRejects } from "https://deno.land/std@0.208.0/testing/asserts.ts";
import { type Document, jwt, ObjectId } from "@deps";
import { assert as structAssert } from "@deps";
import { city, coreApp, getAtcsWithServices, organization, province, road, user } from "../mod.ts";
import { jwtTokenKey } from "@lib";

const RUN = `${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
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
const insertProvince = async () => {
	seq++;
	const row = await province.insertOne({ doc: { name: `استان ${RUN} ${seq}`, english_name: `P ${RUN} ${seq}`, population: 100, area: { type: "MultiPolygon", coordinates: [[[[50, 31], [51, 31], [51, 32], [50, 31]]]] }, center_location: { type: "Point", coordinates: [50.5, 31.5] }, createdAt: new Date(), updatedAt: new Date() } as never, projection: { _id: 1 } });
	return row!._id as ObjectId;
};
const insertCity = async (provinceId: ObjectId) => {
	seq++;
	const row = await city.insertOne({ doc: { name: `شهر ${RUN} ${seq}`, english_name: `C ${RUN} ${seq}`, population: 100, area: { type: "MultiPolygon", coordinates: [[[[50, 31], [51, 31], [51, 32], [50, 31]]]] }, center_location: { type: "Point", coordinates: [50.5, 31.5] }, createdAt: new Date(), updatedAt: new Date() }, relations: { province: { _ids: provinceId, relatedRelations: { cities: true, center: false } } }, projection: { _id: 1 } });
	return row!._id as ObjectId;
};
const AREA = { type: "MultiLineString", coordinates: [[[48.6, 31.3], [48.7, 31.4]]] };
let managerId: ObjectId;
let p1: ObjectId; let p2: ObjectId; let c1: ObjectId; let c2: ObjectId; let roadId: ObjectId; let orgId: ObjectId;

Deno.test("geography fixtures", async () => {
	const u = await user.insertOne({ doc: { first_name: "geo", last_name: "test", father_name: "x", mobile: `0913${String(90000000 + seq)}`, gender: "Male", email: `geo_${RUN}@test.local`, address: "x", level: "Manager", is_active: true, failed_login_attempts: 0, settings: { cities: [], provinces: [] }, createdAt: new Date(), updatedAt: new Date() }, projection: { _id: 1 } });
	managerId = u!._id as ObjectId;
	p1 = await insertProvince(); p2 = await insertProvince();
	c1 = await insertCity(p1); c2 = await insertCity(p2);
});

Deno.test("road.add binds city and rejects mismatched city", async () => {
	await assertRejects(() => runAct("road", "add", { set: { name: `bad ${RUN}`, area: AREA, provinceId: p1.toString(), cityId: c2.toString() }, get: { _id: 1 } }, managerId));
	const created = await runAct("road", "add", { set: { name: `road ${RUN}`, area: AREA, provinceId: p1.toString(), cityId: c1.toString() }, get: { _id: 1, city: { _id: 1, name: 1 }, province: { _id: 1 } } }, managerId);
	roadId = created._id as ObjectId;
	assertEquals(created.city._id.toString(), c1.toString());
});

Deno.test("road.update rejects incompatible province change and accepts matching city", async () => {
	await assertRejects(() => runAct("road", "update", { set: { _id: roadId.toString(), provinceId: p2.toString() }, get: { _id: 1 } }, managerId));
	const updated = await runAct("road", "update", { set: { _id: roadId.toString(), provinceId: p2.toString(), cityId: c2.toString() }, get: { _id: 1, city: { _id: 1 }, province: { _id: 1 } } }, managerId);
	assertEquals(updated.city._id.toString(), c2.toString());
	assertEquals(updated.province._id.toString(), p2.toString());
});

Deno.test("organization.add derives province/city from road and rejects mismatch", async () => {
	const created = await runAct("organization", "add", { set: { code: `G${RUN.slice(-6)}`, name: `org ${RUN}`, is_active: true, createdAt: new Date(), updatedAt: new Date(), roadId: roadId.toString() }, get: { _id: 1, province: { _id: 1 }, city: { _id: 1 } } }, managerId);
	orgId = created._id as ObjectId;
	assertEquals(created.province._id.toString(), p2.toString());
	assertEquals(created.city._id.toString(), c2.toString());
	await assertRejects(() => runAct("organization", "add", { set: { code: `H${RUN.slice(-6)}`, name: `org2 ${RUN}`, is_active: true, createdAt: new Date(), updatedAt: new Date(), provinceId: p1.toString(), cityId: c2.toString() }, get: { _id: 1 } }, managerId));
});

Deno.test("organization.update enforces city/province consistency", async () => {
	await assertRejects(() => runAct("organization", "update", { set: { _id: orgId.toString(), provinceId: p1.toString() }, get: { _id: 1 } }, managerId));
	const updated = await runAct("organization", "update", { set: { _id: orgId.toString(), provinceId: p1.toString(), cityId: c1.toString() }, get: { _id: 1, province: { _id: 1 }, city: { _id: 1 } } }, managerId);
	assertEquals(updated.city._id.toString(), c1.toString());
	assertEquals(updated.province._id.toString(), p1.toString());
});
