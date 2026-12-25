import { object } from "@deps";

export const getAdminNumberingValidator = () =>
	object({
		set: object({}),
		get: object({}),
	});
