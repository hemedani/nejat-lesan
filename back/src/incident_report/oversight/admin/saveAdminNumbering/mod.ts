import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { saveAdminNumberingFn } from "./saveAdminNumbering.fn.ts";
import { saveAdminNumberingValidator } from "./saveAdminNumbering.val.ts";

export const saveAdminNumberingSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "saveAdminNumbering",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: saveAdminNumberingFn,
		validator: saveAdminNumberingValidator(),
	});
