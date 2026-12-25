import { object, objectIdValidation, optional, string } from "@deps";

export const adminSaveListItemValidator = () =>
	object({
		set: object({
			list: string(),
			_id: optional(objectIdValidation),
			label: string(),
		}),
		get: object({}),
	});
