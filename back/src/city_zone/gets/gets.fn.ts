import { type ActFn, ObjectId } from "@deps";
import { city, city_zone } from "../../../mod.ts";

export const getsFn: ActFn = async (body) => {
	const {
		set: { page, limit, name, cities, cityNames, provinceIds },
		get,
	} = body.details;

	const pipeline = [];

	const matchConditions: Record<string, any> = {};

	if (name) {
		matchConditions.name = { $regex: new RegExp(name, "i") };
	}

	if (cities && cities.length > 0) {
		matchConditions["city._id"] = {
			$in: cities.map((id: string) => new ObjectId(id)),
		};
	}

	if (cityNames && cityNames.length > 0) {
		matchConditions["city.name"] = { $in: cityNames };
	}

	if (provinceIds && provinceIds.length > 0) {
		const provinceObjectIds = provinceIds.map(
			(id: string) => new ObjectId(id),
		);

		const provinceCities = await city
			.find({
				filters: { "province._id": { $in: provinceObjectIds } },
				projection: { _id: 1 },
			})
			.toArray();

		const provinceCityIds = provinceCities.map((c) => c._id as ObjectId);

		if (provinceCityIds.length === 0) return [];

		const requestedCityIds: ObjectId[] | null =
			cities && cities.length > 0
				? cities.map((id: string) => new ObjectId(id))
				: null;

		matchConditions["city._id"] = {
			$in: requestedCityIds
				? provinceCityIds.filter((id) =>
					requestedCityIds.some((r) => r.equals(id))
				)
				: provinceCityIds,
		};
	}

	if (Object.keys(matchConditions).length > 0) {
		pipeline.push({ $match: matchConditions });
	}

	pipeline.push({ $sort: { name: 1, _id: 1 } });
	pipeline.push({ $skip: (page - 1) * limit });
	pipeline.push({ $limit: limit });

	const getsCisd = await city_zone
		.aggregation({
			pipeline,
			projection: get,
			options: {
				collation: { locale: "fa", numericOrdering: true },
			},
		})
		.toArray();

	return getsCisd;
};
