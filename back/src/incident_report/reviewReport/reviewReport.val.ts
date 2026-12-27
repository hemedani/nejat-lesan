import { enums, object, objectIdValidation, optional, string } from "@deps";
import { selectStruct } from "../../../mod.ts";

export const reviewReportValidator = () =>
	object({
		set: object({
			reportId: objectIdValidation,
			action: enums([
				"start_review",
				"return",
				"reject",
				"restore",
				"approve",
				"complete",
			]),
			reason: optional(string()),
			rejectCode: optional(
				enums(["duplicate", "invalid", "out_of_scope", "other"]),
			),
			duplicateReportId: optional(string()),
		}),
		get: selectStruct("incident_report", 2),
	});
