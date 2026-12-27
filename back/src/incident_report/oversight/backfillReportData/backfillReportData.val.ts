import {
	array,
	boolean,
	number,
	object,
	objectIdValidation,
	optional,
	record,
	string,
} from "@deps";

const errorEntry = object({
	target: string(),
	id: string(),
	error: string(),
});

const unresolvedEntry = object({
	target: string(),
	id: string(),
	missing: array(string()),
});

const summaryShape = object({
	dryRun: optional(boolean()),
	scanned: optional(number()),
	changed: optional(number()),
	skipped: optional(number()),
	errors: optional(array(errorEntry)),
	unresolvedGeography: optional(array(unresolvedEntry)),
	unmatchedValues: optional(record(string(), record(string(), number()))),
	perField: optional(record(string(), number())),
});

export const backfillReportDataValidator = () => {
	return object({
		set: object({
			dryRun: optional(boolean()),
			limit: optional(number()),
			reportIds: optional(array(objectIdValidation)),
			defaultOrganizationId: optional(objectIdValidation),
			defaultRoadId: optional(objectIdValidation),
		}),
		get: summaryShape,
	});
};
