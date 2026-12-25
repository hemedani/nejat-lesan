import { boolean, object, objectIdValidation, optional, string } from "@deps";

export const adminSaveUserValidator = () =>
	object({
		set: object({
			_id: objectIdValidation,
			first_name: string(),
			last_name: optional(string()),
			// Kept a plain string so the policy's Persian role message surfaces
			// instead of a generic validator error.
			level: string(),
			is_active: boolean(),
		}),
		get: object({}),
	});
