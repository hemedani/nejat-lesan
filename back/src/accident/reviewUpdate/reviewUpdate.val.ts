import {
	array,
	coerce,
	date,
	nullable,
	object,
	objectIdValidation,
	optional,
	string,
} from "@deps";
import { selectStruct } from "../../../mod.ts";
import { accidentSetSchema } from "../accidentSetSchema.ts";

const pure = accidentSetSchema.schema as Record<string, unknown>;

const PURE_KEYS = [
	"date_of_accident",
	"location",
	"travel_direction",
	"kilometer",
	"meter",
	"dead_count",
	"injured_count",
	"has_witness",
	"news_number",
	"police_present",
	"police_expert_name",
	"police_arrival_time",
	"officer_cause_description",
	"incident_payload",
	"vehicle_dtos",
	"pedestrian_dtos",
	"people_dtos",
	"facility_damage_dtos",
] as const;

const SINGLE_RELATION_KEYS = [
	"laneId",
	"policeStationId",
	"croquisTypeId",
	"provinceId",
	"cityId",
	"roadId",
	"trafficZoneId",
	"cityZoneId",
	"typeId",
	"positionId",
	"rulingTypeId",
	"lightStatusId",
	"collisionTypeId",
	"incidentSeverityId",
	"roadSituationId",
	"roadRepairTypeId",
	"shoulderStatusId",
] as const;

const MULTI_RELATION_KEYS = [
	"areaUsagesIds",
	"airStatusesIds",
	"roadDefectsIds",
	"humanReasonsIds",
	"vehicleReasonsIds",
	"equipmentDamagesIds",
	"roadSurfaceConditionsIds",
	"attachmentsIds",
] as const;

const allowed: Record<string, any> = {};
for (const key of PURE_KEYS) {
	allowed[key] = optional(nullable(pure[key] as never));
}
for (const key of SINGLE_RELATION_KEYS) {
	allowed[key] = optional(nullable(objectIdValidation));
}
for (const key of MULTI_RELATION_KEYS) {
	allowed[key] = optional(array(objectIdValidation));
}
for (const key of ["office_notes", "sketch_series", "sketch_serial"]) {
	allowed[key] = optional(nullable(string()));
}

export const reviewUpdateValidator = () => {
	return object({
		set: object({
			_id: objectIdValidation,
			expectedUpdatedAt: coerce(
				date(),
				string(),
				(value) => new Date(value),
			),
			patch: object({ ...allowed }),
		}),
		get: selectStruct("accident", 1),
	});
};
