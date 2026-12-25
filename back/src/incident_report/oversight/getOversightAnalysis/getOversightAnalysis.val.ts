import {
	array,
	enums,
	object,
	objectIdValidation,
	optional,
	string,
} from "@deps";
import {
	ANALYSIS_KEYS,
	ANALYSIS_PERIODS,
} from "../analysis/analysisConstants.ts";

export const getOversightAnalysisValidator = () =>
	object({
		set: object({
			organizationId: optional(objectIdValidation),
			analysis: enums([...ANALYSIS_KEYS]),
			period: optional(enums([...ANALYSIS_PERIODS])),
			impact: optional(string()),
			dateFrom: optional(string()),
			dateTo: optional(string()),
			sendFrom: optional(string()),
			sendTo: optional(string()),
			number: optional(string()),
			type: optional(enums(["damage", "crash"])),
			status: optional(enums(["approved", "completed"])),
			severity: optional(string()),
			collision: optional(string()),
			officerIds: optional(array(objectIdValidation)),
			travelDirection: optional(enums(["WEST", "EAST"])),
			lighting: optional(string()),
			weather: optional(string()),
			vehicle: optional(string()),
			cargo: optional(string()),
			holidays: optional(array(string())),
		}),
		// Empty on purpose: the projection lives in the server-side model builder,
		// and an empty struct means a client cannot widen it.
		get: object({}),
	});
