import { setTokens, setUser } from "@lib";
import { coreApp } from "../../../../mod.ts";
import { getOversightAnalysisFn } from "./getOversightAnalysis.fn.ts";
import { getOversightAnalysisValidator } from "./getOversightAnalysis.val.ts";

export const getOversightAnalysisSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "getOversightAnalysis",
		// No `grantAccess`: the scope depends on the caller's organization, which only
		// the act can resolve. `resolveOversightScope` refuses every other level.
		preAct: [setTokens, setUser],
		fn: getOversightAnalysisFn,
		validator: getOversightAnalysisValidator(),
	});
