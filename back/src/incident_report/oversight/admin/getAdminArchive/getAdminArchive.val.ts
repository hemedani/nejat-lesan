import { object } from "@deps";

export const getAdminArchiveValidator = () =>
	object({
		set: object({}),
		get: object({}),
	});
