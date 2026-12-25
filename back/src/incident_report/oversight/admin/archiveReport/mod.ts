import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { archiveReportFn } from "./archiveReport.fn.ts";
import { archiveReportValidator } from "./archiveReport.val.ts";

export const archiveReportSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "archiveReport",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: archiveReportFn,
		validator: archiveReportValidator(),
	});
