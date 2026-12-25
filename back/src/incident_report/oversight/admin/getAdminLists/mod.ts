import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { getAdminListsFn } from "./getAdminLists.fn.ts";
import { getAdminListsValidator } from "./getAdminLists.val.ts";

export const getAdminListsSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "getAdminLists",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: getAdminListsFn,
		validator: getAdminListsValidator(),
	});
