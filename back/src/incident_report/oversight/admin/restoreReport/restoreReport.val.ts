import { enums, object, objectIdValidation, optional, string } from "@deps";

export const restoreReportValidator = () =>
	object({
		set: object({
			_id: objectIdValidation,
			source: optional(enums(["accident", "incident_report"])),
			reason: string(),
		}),
		get: object({}),
	});
