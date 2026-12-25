import { type ActFn } from "@deps";
import { readListItems } from "../store.ts";

export const getAdminListsFn: ActFn = async () => {
	const [collision, equipment, vehicle] = await Promise.all([
		readListItems("collision"),
		readListItems("equipment"),
		readListItems("vehicle"),
	]);
	return { lists: { collision, equipment, vehicle } };
};
