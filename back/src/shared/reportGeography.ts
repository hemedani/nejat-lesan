import { ObjectId } from "@deps";
import { city, organization, road } from "../../mod.ts";
import { throwError } from "@lib";

type RelationRef = { _id?: ObjectId } | Array<{ _id?: ObjectId }> | null;

const idOf = (value: RelationRef): string | null => {
	if (!value) return null;
	if (Array.isArray(value)) {
		const first = value[0]?._id;
		return first ? first.toString() : null;
	}
	return value._id ? value._id.toString() : null;
};

const toObjectId = (value?: string | null): ObjectId | null =>
	value && ObjectId.isValid(value) ? new ObjectId(value) : null;

export const assertCityInProvince = async (
	cityId: string | ObjectId,
	provinceId: string | ObjectId,
): Promise<{ provinceId: string; cityId: string }> => {
	const cityOid = toObjectId(String(cityId));
	const provinceOid = toObjectId(String(provinceId));
	if (!cityOid) return throwError("شهر انتخاب‌شده یافت نشد") as never;
	const record = await city.findOne({
		filters: { _id: cityOid },
		projection: { _id: 1, "province._id": 1 },
	}) as { _id?: ObjectId; province?: { _id?: ObjectId } } | null;
	if (!record) return throwError("شهر انتخاب‌شده یافت نشد") as never;
	const cityProvinceId = record.province?._id?.toString() ?? null;
	if (
		provinceOid && cityProvinceId &&
		cityProvinceId !== provinceOid.toString()
	) {
		return throwError("شهر انتخاب‌شده متعلق به این استان نیست") as never;
	}
	return {
		cityId: record._id!.toString(),
		provinceId: provinceOid?.toString() ?? cityProvinceId ?? String(provinceId),
	};
};

export const resolveReportGeography = async (input: {
	roadId?: string | null;
	organizationId?: string | null;
	provinceId?: string | null;
	cityId?: string | null;
}): Promise<{
	organizationId: string | null;
	roadId: string | null;
	provinceId: string | null;
	cityId: string | null;
}> => {
	let roadId = input.roadId ?? null;
	let organizationId = input.organizationId ?? null;
	let provinceId = input.provinceId ?? null;
	let cityId = input.cityId ?? null;

	type RoadRecord = {
		_id?: ObjectId;
		province?: RelationRef;
		city?: RelationRef;
	};
	let roadRecord: RoadRecord | null = null;
	const roadOid = toObjectId(roadId);
	if (roadOid) {
		roadRecord = await road.findOne({
			filters: { _id: roadOid },
			projection: { _id: 1, "province._id": 1, "city._id": 1 },
		}) as RoadRecord | null;
	}

	type OrgRecord = {
		_id?: ObjectId;
		road?: RelationRef;
		province?: RelationRef;
		city?: RelationRef;
	};
	let orgRecord: OrgRecord | null = null;
	const orgOid = toObjectId(organizationId);
	if (orgOid) {
		orgRecord = await organization.findOne({
			filters: { _id: orgOid },
			projection: {
				_id: 1,
				"road._id": 1,
				"province._id": 1,
				"city._id": 1,
			},
		}) as OrgRecord | null;
	}

	if (!roadId && orgRecord) {
		const orgRoadId = idOf(orgRecord.road ?? null);
		if (orgRoadId) {
			roadId = orgRoadId;
			const oid = toObjectId(roadId);
			if (oid) {
				roadRecord = await road.findOne({
					filters: { _id: oid },
					projection: { _id: 1, "province._id": 1, "city._id": 1 },
				}) as RoadRecord | null;
			}
		}
	}

	if (!organizationId && roadId) {
		const roadOidForOrg = toObjectId(roadId);
		if (roadOidForOrg) {
			const onRoad = await organization.findOne({
				filters: { "road._id": roadOidForOrg },
				projection: { _id: 1 },
			}) as { _id?: ObjectId } | null;
			if (onRoad?._id) organizationId = onRoad._id.toString();
		}
	}

	if (!provinceId) {
		provinceId = idOf(roadRecord?.province ?? null) ??
			idOf(orgRecord?.province ?? null);
	}
	if (!cityId) {
		cityId = idOf(roadRecord?.city ?? null) ?? idOf(orgRecord?.city ?? null);
	}

	if (cityId) {
		const cityOid = toObjectId(cityId);
		if (cityOid) {
			const cityRecord = await city.findOne({
				filters: { _id: cityOid },
				projection: { _id: 1, "province._id": 1 },
			}) as { province?: { _id?: ObjectId } } | null;
			const cityProvince = cityRecord?.province?._id?.toString() ?? null;
			if (!provinceId && cityProvince) provinceId = cityProvince;
			if (
				provinceId && cityProvince && cityProvince !== provinceId
			) {
				return throwError("شهر انتخاب‌شده متعلق به این استان نیست") as never;
			}
		}
	}

	return { organizationId, roadId, provinceId, cityId };
};
