import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { getAdminAuditFn } from "./getAdminAudit.fn.ts";
import { getAdminAuditValidator } from "./getAdminAudit.val.ts";

export const getAdminAuditSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "getAdminAudit",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: getAdminAuditFn,
		validator: getAdminAuditValidator(),
	});
