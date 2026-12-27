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
import { incident_report_pure_set } from "../setSchema.ts";

const pure = incident_report_pure_set as Record<string, unknown>;

const PURE_KEYS = [
	"occurred_at",
	"location",
	"gps_coords",
	"gps_accuracy",
	"travel_direction",
	"kilometer",
	"meter",
	"description",
	"is_hazard",
	"needs_repair",
	"follow_up_required",
	"temporary_action",
] as const;

const SINGLE_RELATION_KEYS = [
	"policeStationId",
	"provinceId",
	"cityId",
	"roadId",
	"trafficZoneId",
	"cityZoneId",
	"positionId",
	"incidentSeverityId",
	"lightStatusId",
	"roadSituationId",
	"shoulderStatusId",
] as const;

const MULTI_RELATION_KEYS = [
	"roadDefectsIds",
	"equipmentDamagesIds",
	"airStatusesIds",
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
allowed.office_notes = optional(nullable(string()));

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
		get: selectStruct("incident_report", 1),
	});
};
