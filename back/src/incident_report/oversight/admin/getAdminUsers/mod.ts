import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { getAdminUsersFn } from "./getAdminUsers.fn.ts";
import { getAdminUsersValidator } from "./getAdminUsers.val.ts";

export const getAdminUsersSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "getAdminUsers",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: getAdminUsersFn,
		validator: getAdminUsersValidator(),
	});
