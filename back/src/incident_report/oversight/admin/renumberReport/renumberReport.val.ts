import { enums, object, objectIdValidation, optional, string } from "@deps";

export const renumberReportValidator = () =>
	object({
		set: object({
			_id: objectIdValidation,
			source: optional(enums(["accident", "incident_report"])),
			number: string(),
			reason: string(),
		}),
		get: object({}),
	});
