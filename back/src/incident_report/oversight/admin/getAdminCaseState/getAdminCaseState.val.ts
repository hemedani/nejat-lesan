import { enums, object, objectIdValidation, optional } from "@deps";

export const getAdminCaseStateValidator = () =>
	object({
		set: object({
			_id: objectIdValidation,
			source: optional(enums(["accident", "incident_report"])),
		}),
		get: object({}),
	});
