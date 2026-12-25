import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { getAdminNumberingFn } from "./getAdminNumbering.fn.ts";
import { getAdminNumberingValidator } from "./getAdminNumbering.val.ts";

export const getAdminNumberingSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "getAdminNumbering",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: getAdminNumberingFn,
		validator: getAdminNumberingValidator(),
	});
