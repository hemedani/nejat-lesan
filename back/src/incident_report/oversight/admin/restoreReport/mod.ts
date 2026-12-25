import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { restoreReportFn } from "./restoreReport.fn.ts";
import { restoreReportValidator } from "./restoreReport.val.ts";

export const restoreReportSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "restoreReport",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: restoreReportFn,
		validator: restoreReportValidator(),
	});
