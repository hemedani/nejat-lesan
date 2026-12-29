import { type ActFn, ObjectId } from "@deps";
import { coreApp, organization, road } from "../../../mod.ts";
import type { MyContext } from "@lib";
import { throwError } from "@lib";
import { assertCityInProvince } from "../../shared/reportGeography.ts";

export const addFn: ActFn = async (body) => {
	const { set, get } = body.details;
	const { user }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;

	let {
		roadId,
		provinceId,
		cityId,
		headId,
		logoId,
		...rest
	} = set;

	const organizationType = (rest.organization_type as string | undefined) ??
		"intra_city";
	rest.organization_type = organizationType;
	// سازمان بین‌شهری «شهر» ندارد: نه از ورودی می‌پذیریم و نه از راه پر می‌کنیم.
	const interCity = organizationType === "inter_city";
	if (interCity) cityId = undefined;

	const relations: Record<string, any> = {
		registrer: {
			_ids: user._id,
		},
	};

	if (roadId) {
		const roadDoc = await road.findOne({
			filters: { _id: new ObjectId(roadId as string) },
			projection: { _id: 1, "province._id": 1, "city._id": 1 },
		}) as {
			province?: { _id?: ObjectId };
			city?: { _id?: ObjectId };
		} | null;
		if (!roadDoc) return throwError("راه مورد نظر یافت نشد");
		if (!provinceId && roadDoc.province?._id) {
			provinceId = roadDoc.province._id.toString();
		}
		if (!interCity && !cityId && roadDoc.city?._id) {
			cityId = roadDoc.city._id.toString();
		}
		relations.road = {
			_ids: new ObjectId(roadId as string),
			relatedRelations: { organization: true },
		};
	}

	if (cityId && provinceId) {
		await assertCityInProvince(
			cityId as string,
			provinceId as string,
		);
	}
	if (provinceId) {
		relations.province = {
			_ids: new ObjectId(provinceId as string),
		};
	}
	if (cityId) {
		relations.city = {
			_ids: new ObjectId(cityId as string),
		};
	}

	if (headId) {
		relations.head = {
			_ids: new ObjectId(headId as string),
		};
	}
	if (logoId) {
		relations.logo = {
			_ids: new ObjectId(logoId as string),
		};
	}

	return await organization.insertOne({
		doc: rest as Record<string, any>,
		relations,
		projection: get,
	});
};
