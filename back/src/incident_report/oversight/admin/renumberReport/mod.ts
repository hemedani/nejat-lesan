import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { renumberReportFn } from "./renumberReport.fn.ts";
import { renumberReportValidator } from "./renumberReport.val.ts";

export const renumberReportSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "renumberReport",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: renumberReportFn,
		validator: renumberReportValidator(),
	});
