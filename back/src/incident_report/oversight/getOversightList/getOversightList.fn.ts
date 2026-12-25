import { type ActFn } from "@deps";
import { coreApp } from "../../../../mod.ts";
import { type MyContext } from "@lib";
import { archivedReportIds, withArchivedExclusion } from "../admin/store.ts";
import { resolveOversightScope } from "../filters.ts";
import { prepareOversightFilters } from "../filterValues.ts";
import {
	buildOversightPipeline,
	mapPointsPipeline,
	type OversightFilters,
	type OversightRowFilters,
	scopeCountPipeline,
	statusCountsPipeline,
} from "../pipeline.ts";

/**
 * One list of everything an organization filed from the patrol app: accidents and
 * non-accident reports together.
 *
 * Runs through the **raw** collection driver on purpose. Lesan's `aggregation()`
 * appends `$lookup`/`$unwind`/`$project` stages derived from the client's `get`,
 * which cannot follow a `$unionWith` branch into a second collection and would
 * corrupt the `$facet` at the end of the pipeline.
 */
export const getOversightListFn: ActFn = async (body) => {
	const set = (body.details.set ?? {}) as Record<string, unknown>;
	const { user }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;

	// Floored as well as clamped: `number()` lets a client send `page: 2.5`, and a
	// fractional `$skip` is a server error rather than a page.
	const page = Math.max(1, Math.floor(Number(set.page ?? 1)));
	const limit = Math.min(
		200,
		Math.max(1, Math.floor(Number(set.limit ?? 25))),
	);

	const scope = withArchivedExclusion(
		await resolveOversightScope(
			user as never,
			typeof set.organizationId === "string" ? set.organizationId : undefined,
		),
		await archivedReportIds(),
	);

	const rowFilters = prepareOversightFilters(set);
	const filters: OversightFilters = {
		...rowFilters,
		page,
		limit,
		sort: set.sort === "queue" ? "queue" : "newest",
	};
	const includeMap = set.includeMap === true;
	const scopeReviewStatus = Array.isArray(set.scopeReviewStatus)
		? (set.scopeReviewStatus as unknown[]).filter(
			(value): value is string => typeof value === "string",
		)
		: undefined;
	const scopeGroupKeys = Array.isArray(set.scopeGroupKeys)
		? (set.scopeGroupKeys as unknown[]).filter(
			(value): value is string => typeof value === "string",
		)
		: undefined;
	const scopeFilters: OversightRowFilters | null =
		includeMap && scopeReviewStatus?.length
			? {
				reviewStatus: scopeReviewStatus,
				...(scopeGroupKeys?.length
					? { groupKeys: scopeGroupKeys }
					: {}),
			}
			: null;

	const collection = coreApp.odm.getCollection("incident_report");
	const [
		resultRows,
		countRows,
		pointRows,
		scopeCountRows,
	] = await Promise.all([
		collection.aggregate(buildOversightPipeline({ scope, filters }))
			.toArray(),
		collection.aggregate(statusCountsPipeline(scope, rowFilters))
			.toArray(),
		includeMap
			? collection.aggregate(mapPointsPipeline(scope, rowFilters))
				.toArray()
			: Promise.resolve([]),
		scopeFilters
			? collection.aggregate(scopeCountPipeline(scope, scopeFilters))
				.toArray()
			: Promise.resolve([]),
	]);

	const [result] = resultRows;
	const facet = (result ?? { rows: [], total: [] }) as {
		rows?: Array<Record<string, unknown>>;
		total?: Array<{ n: number }>;
	};

	const statusCounts: Record<string, number> = {};
	for (const row of countRows as Array<{ _id?: unknown; n?: number }>) {
		const key = typeof row._id === "string" ? row._id : "submitted";
		statusCounts[key] = (statusCounts[key] ?? 0) + (row.n ?? 0);
	}

	const total = facet.total?.[0]?.n ?? 0;
	const base = {
		rows: facet.rows ?? [],
		total,
		statusCounts,
	};
	if (!includeMap) return base;

	const scopeTotal = scopeFilters
		? ((scopeCountRows as Array<{ n?: number }>)[0]?.n ?? 0)
		: total;
	return {
		...base,
		map: {
			scopeTotal,
			points: pointRows as Array<Record<string, unknown>>,
		},
	};
};
