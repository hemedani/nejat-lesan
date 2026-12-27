import { coerce, date, object, objectIdValidation, string } from "@deps";
import { selectStruct } from "../../../mod.ts";

export const reviewUpdateFormAnswersValidator = () =>
	object({
		set: object({
			_id: objectIdValidation,
			expectedUpdatedAt: coerce(
				date(),
				string(),
				(value) => new Date(value),
			),
			answers: object(),
		}),
		get: selectStruct("incident_report", 1),
	});
