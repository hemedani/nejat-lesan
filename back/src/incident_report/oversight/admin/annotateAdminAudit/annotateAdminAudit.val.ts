import { enums, object, optional, string } from "@deps";

export const annotateAdminAuditValidator = () =>
	object({
		set: object({
			eventId: string(),
			note: string(),
			reportId: optional(string()),
			source: optional(enums(["accident", "incident_report"])),
			targetAction: optional(string()),
		}),
		get: object({}),
	});
