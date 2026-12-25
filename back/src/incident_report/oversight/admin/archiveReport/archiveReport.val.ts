import { enums, object, objectIdValidation, optional, string } from "@deps";

export const archiveReportValidator = () =>
	object({
		set: object({
			_id: objectIdValidation,
			source: optional(enums(["accident", "incident_report"])),
			reason: string(),
		}),
		get: object({}),
	});
