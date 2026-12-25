import { type ActFn } from "@deps";
import { coreApp } from "../../../../mod.ts";
import { type MyContext } from "@lib";
import { archivedReportIds, withArchivedExclusion } from "../admin/store.ts";
import { resolveOversightScope } from "../filters.ts";
import { isTemporalAnalysis } from "../analysis/analysisConstants.ts";
import {
	analysisBaseMatch,
	prepareAnalysisFilters,
} from "../analysis/analysisFilters.ts";
import {
	baseBoundsPipeline,
	buildAnalysisPipeline,
} from "../analysis/analysisPipeline.ts";
import {
	type AnalysisGroupRow,
	type AnalysisPeriod,
	buildAnalysisModel,
	buildAnalysisPeriods,
} from "../analysis/analysisModel.ts";

/**
 * The read-only analysis screen's single aggregation entry point.
 *
 * Runs through the **raw** collection driver for the same reason as
 * `getOversightList`: the model builder owns the projection, and Lesan's
 * `aggregation()` would append lookup/project stages derived from the client's
 * `get` on top of the `$group`.
 */
export const getOversightAnalysisFn: ActFn = async (body) => {
	const set = (body.details.set ?? {}) as Record<string, unknown>;
	const { user }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;

	const filters = prepareAnalysisFilters(set);
	const scope = withArchivedExclusion(
		await resolveOversightScope(user as never, filters.organizationId),
		await archivedReportIds(),
	);
	const base = analysisBaseMatch(scope);
	const collection = coreApp.odm.getCollection("accident");

	let periods: AnalysisPeriod[] = [];
	if (isTemporalAnalysis(filters.analysis)) {
		const bounds: { startIso?: string; endIso?: string } = {
			startIso: filters.dateFrom,
			endIso: filters.dateTo,
		};
		// Periods span the base population's min/max before the other filters, so
		// a narrowed chart still shows its empty periods.
		if (!bounds.startIso || !bounds.endIso) {
			const rows = await collection.aggregate(baseBoundsPipeline(base))
				.toArray();
			const row = rows[0] as { min?: string; max?: string } | undefined;
			if (!bounds.startIso && typeof row?.min === "string") {
				bounds.startIso = row.min;
			}
			if (!bounds.endIso && typeof row?.max === "string") {
				bounds.endIso = row.max;
			}
		}
		periods = buildAnalysisPeriods(filters.period, bounds);
	}

	const groups = await collection.aggregate(
		buildAnalysisPipeline(filters, base),
	).toArray();
	const total = groups.reduce(
		(sum, row) => sum + Number((row as { n?: number }).n ?? 0),
		0,
	);

	return buildAnalysisModel({
		filters,
		total,
		groups: groups as AnalysisGroupRow[],
		periods,
	});
};
