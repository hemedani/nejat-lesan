import { type ActFn } from "@deps";
import { readAdminUsers } from "../store.ts";

export const getAdminUsersFn: ActFn = async () => {
	return { users: await readAdminUsers() };
};
