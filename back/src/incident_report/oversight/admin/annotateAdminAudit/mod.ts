import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { annotateAdminAuditFn } from "./annotateAdminAudit.fn.ts";
import { annotateAdminAuditValidator } from "./annotateAdminAudit.val.ts";

export const annotateAdminAuditSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "annotateAdminAudit",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: annotateAdminAuditFn,
		validator: annotateAdminAuditValidator(),
	});
