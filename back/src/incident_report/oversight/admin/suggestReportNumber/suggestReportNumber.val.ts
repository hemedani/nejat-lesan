import { enums, object, objectIdValidation, optional } from "@deps";

export const suggestReportNumberValidator = () =>
	object({
		set: object({
			_id: objectIdValidation,
			source: optional(enums(["accident", "incident_report"])),
		}),
		get: object({}),
	});
