import { adminSetup } from "./admin/mod.ts";
import { backfillReportDataSetup } from "./backfillReportData/mod.ts";
import { getOversightAnalysisSetup } from "./getOversightAnalysis/mod.ts";
import { getOversightListSetup } from "./getOversightList/mod.ts";
import { getOversightStatsSetup } from "./getOversightStats/mod.ts";
import { reviewReportsSetup } from "./reviewReports/mod.ts";

/**
 * The oversight console's server surface.
 *
 * These acts live on `incident_report` because that model owns the shared review
 * lifecycle. They inherit the `incident_patrol` module gate automatically through
 * the `incident_report.*` wildcard in `INCIDENT_SCHEMAS`.
 */
export const oversightSetup = () => {
	adminSetup();
	backfillReportDataSetup();
	getOversightAnalysisSetup();
	getOversightListSetup();
	getOversightStatsSetup();
	reviewReportsSetup();
};
