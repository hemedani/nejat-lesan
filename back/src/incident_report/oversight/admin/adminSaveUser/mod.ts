import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { adminSaveUserFn } from "./adminSaveUser.fn.ts";
import { adminSaveUserValidator } from "./adminSaveUser.val.ts";

export const adminSaveUserSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "adminSaveUser",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: adminSaveUserFn,
		validator: adminSaveUserValidator(),
	});
