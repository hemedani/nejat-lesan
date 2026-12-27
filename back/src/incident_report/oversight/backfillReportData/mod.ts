import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../mod.ts";
import { backfillReportDataFn } from "./backfillReportData.fn.ts";
import { backfillReportDataValidator } from "./backfillReportData.val.ts";

export const backfillReportDataSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "backfillReportData",
		preAct: [
			setTokens,
			setUser,
			grantAccess({
				levels: ["Manager", "Ghost"],
			}),
		],
		fn: backfillReportDataFn,
		validator: backfillReportDataValidator(),
	});
