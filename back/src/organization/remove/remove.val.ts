import { boolean, enums, object, objectIdValidation, optional } from "@deps";

export const removeValidator = () => {
	return object({
		set: object({
			// Was a bare `string()`, so a malformed id reached `new ObjectId(...)` in
			// the act and surfaced as an unhandled driver error instead of a
			// validation message. Every other `remove` validator uses this.
			_id: objectIdValidation,
			hardCascade: optional(boolean()),
		}),
		get: object({
			success: optional(enums([0, 1])),
		}),
	});
};
