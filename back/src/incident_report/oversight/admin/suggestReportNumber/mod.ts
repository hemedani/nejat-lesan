import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { suggestReportNumberFn } from "./suggestReportNumber.fn.ts";
import { suggestReportNumberValidator } from "./suggestReportNumber.val.ts";

export const suggestReportNumberSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "suggestReportNumber",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: suggestReportNumberFn,
		validator: suggestReportNumberValidator(),
	});
