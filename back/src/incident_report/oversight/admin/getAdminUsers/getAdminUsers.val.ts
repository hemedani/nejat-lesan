import { object } from "@deps";

export const getAdminUsersValidator = () =>
	object({
		set: object({}),
		get: object({}),
	});
