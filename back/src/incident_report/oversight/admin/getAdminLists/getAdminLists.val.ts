import { object } from "@deps";

export const getAdminListsValidator = () =>
	object({
		set: object({}),
		get: object({}),
	});
