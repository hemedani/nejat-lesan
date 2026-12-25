import { type ActFn } from "@deps";
import { currentNumbering } from "../store.ts";

export const getAdminNumberingFn: ActFn = async () => {
	return { numbering: await currentNumbering() };
};
