import { ObjectId } from "@deps";
import type { ReviewEditSource } from "./reviewEditPolicy.ts";

const ACCIDENT_SINGLE: Record<string, string> = {
	laneId: "lane",
	policeStationId: "police_station",
	croquisTypeId: "croquis_type",
	provinceId: "province",
	cityId: "city",
	roadId: "road",
	trafficZoneId: "traffic_zone",
	cityZoneId: "city_zone",
	typeId: "type",
	positionId: "position",
	rulingTypeId: "ruling_type",
	lightStatusId: "light_status",
	collisionTypeId: "collision_type",
	incidentSeverityId: "incident_severity",
	roadSituationId: "road_situation",
	roadRepairTypeId: "road_repair_type",
	shoulderStatusId: "shoulder_status",
};

const ACCIDENT_MULTI: Record<string, string> = {
	areaUsagesIds: "area_usages",
	airStatusesIds: "air_statuses",
	roadDefectsIds: "road_defects",
	humanReasonsIds: "human_reasons",
	vehicleReasonsIds: "vehicle_reasons",
	equipmentDamagesIds: "equipment_damages",
	roadSurfaceConditionsIds: "road_surface_conditions",
	attachmentsIds: "attachments",
};

const INCIDENT_REPORT_SINGLE: Record<string, string> = {
	policeStationId: "police_station",
	provinceId: "province",
	cityId: "city",
	roadId: "road",
	trafficZoneId: "traffic_zone",
	cityZoneId: "city_zone",
	positionId: "position",
	incidentSeverityId: "incident_severity",
	lightStatusId: "light_status",
	roadSituationId: "road_situation",
	shoulderStatusId: "shoulder_status",
};

const INCIDENT_REPORT_MULTI: Record<string, string> = {
	roadDefectsIds: "road_defects",
	equipmentDamagesIds: "equipment_damages",
	airStatusesIds: "air_statuses",
	roadSurfaceConditionsIds: "road_surface_conditions",
	attachmentsIds: "attachments",
};

const singleFor = (source: ReviewEditSource): Record<string, string> =>
	source === "accident" ? ACCIDENT_SINGLE : INCIDENT_REPORT_SINGLE;

const multiFor = (source: ReviewEditSource): Record<string, string> =>
	source === "accident" ? ACCIDENT_MULTI : INCIDENT_REPORT_MULTI;

export const splitReviewRelations = (
	source: ReviewEditSource,
	patch: Record<string, unknown>,
): {
	doc: Record<string, unknown>;
	relations: Record<string, { _ids: unknown | unknown[] }>;
} => {
	const doc: Record<string, unknown> = {};
	const relations: Record<string, { _ids: unknown | unknown[] }> = {};
	const single = singleFor(source);
	const multi = multiFor(source);
	for (const [key, value] of Object.entries(patch)) {
		if (key in single) {
			const relation = single[key];
			if (value === null || value === undefined || value === "") {
				relations[relation] = { _ids: [] };
			} else {
				relations[relation] = { _ids: new ObjectId(value as string) };
			}
			continue;
		}
		if (key in multi) {
			const relation = multi[key];
			const ids = Array.isArray(value) ? value : [];
			relations[relation] = {
				_ids: ids.map((id) => new ObjectId(id as string)),
			};
			continue;
		}
		doc[key] = value;
	}
	return { doc, relations };
};
