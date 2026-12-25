import { enums, object, optional, string } from "@deps";

export const getAdminAuditValidator = () =>
	object({
		set: object({
			reportId: optional(string()),
			source: optional(enums(["accident", "incident_report"])),
		}),
		get: object({}),
	});
