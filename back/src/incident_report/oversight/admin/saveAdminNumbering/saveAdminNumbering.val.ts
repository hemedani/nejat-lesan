import { number, object, string, union } from "@deps";

export const saveAdminNumberingValidator = () =>
	object({
		set: object({
			damage: string(),
			crash: string(),
			defect: string(),
			next: union([string(), number()]),
		}),
		get: object({}),
	});
