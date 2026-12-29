import { type Document, ObjectId } from "@deps";
import moment from "npm:jalali-moment";
import type { OversightGeometry } from "./filterValues.ts";

/**
 * The filters that decide *which* rows, as opposed to how many of them come
 * back. Paging is the one thing that is not part of this: `getOversightList`
 * adds it, the statistics acts do not — a count has no page.
 */
export type OversightRowFilters = {
	dateFrom?: string;
	dateTo?: string;
	/** `accident`, or one or more `form_definition_id` values. */
	groupKeys?: string[];
	syncStatus?: string[];
	reviewStatus?: string[];
	officerIds?: string[];
	appVersions?: string[];
	unlinkedOnly?: boolean;
	search?: string;
	numberTokens?: string[];
	accidentTypes?: string[];
	collisionTypes?: string[];
	travelDirection?: "WEST" | "EAST";
	sendFrom?: string;
	sendTo?: string;
	geometry?: OversightGeometry;
};

/** Ordering of the list: newest first, or the review queue order. */
export type OversightSort = "newest" | "queue";

/** The filters the oversight console can combine. */
export type OversightFilters = OversightRowFilters & {
	page: number;
	limit: number;
	sort?: OversightSort;
};

/** The synthetic key the accident branch carries, matching the console's grouping. */
export const ACCIDENT_GROUP_KEY = "accident";

/**
 * Only what the console renders. Without this the embedded `officer` and `road`
 * relations would come back whole — each officer's full user document per row.
 */
export const ROW_PROJECTION: Document = {
	_id: 1,
	report_id: 1,
	source: 1,
	sort_at: 1,
	occurred_at: 1,
	reported_at: 1,
	group_key: 1,
	group_title: 1,
	group_icon: 1,
	sync_status: 1,
	rejection_reason: 1,
	review_status: 1,
	review_reason: 1,
	reviewed_at: 1,
	completed_at: 1,
	location: 1,
	kilometer: 1,
	meter: 1,
	description: 1,
	submitted_from: 1,
	serial: 1,
	"organization._id": 1,
	"officer._id": 1,
	"officer.first_name": 1,
	"officer.last_name": 1,
	"officer.personnel_code": 1,
	"patrol_unit._id": 1,
	"patrol_unit.name": 1,
	"road._id": 1,
	"road.name": 1,
	"form_definition_id": 1,
	"type._id": 1,
	"type.name": 1,
	"collision_type._id": 1,
	"collision_type.name": 1,
	travel_direction: 1,
	"incident_severity._id": 1,
	"incident_severity.name": 1,
};

const ids = (values: string[]): ObjectId[] =>
	values.filter((value) => ObjectId.isValid(value)).map((value) =>
		new ObjectId(value)
	);

/** `{ $in: [] }` matches nothing — the sentinel that disables one branch. */
const matchNothing = { _id: { $in: [] as ObjectId[] } };

/**
 * Treat a search term as literal text, never as a pattern.
 *
 * The term arrives straight from a console search box, so a raw `$regex` would let
 * one caller inject quantifiers — `(a+)+` is exponential, and a stalled regex holds
 * a collection cursor for everybody else querying it — or probe the filter's own
 * behaviour with anchors and alternations. A literal match is what the user meant
 * by typing the text anyway.
 *
 * The class is the full PCRE metacharacter set MongoDB compiles: `.` `\` `+` `*`
 * `?` `(` `)` `[` `]` `{` `}` `|` `^` `$`. This is the same idiom already used by
 * `user.getUsers`, `user.countUsers` and `seedShared`.
 *
 * `-` is deliberately left alone. It is only special *inside* a character class,
 * and no character class can survive this function because `[` and `]` are escaped
 * first — so a personnel code like `123-456` stays `123-456` and still matches
 * literally. Persian letters and Persian/ASCII digits are not metacharacters and
 * pass through untouched.
 */
const escapeRegex = (term: string): string =>
	term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * When a row reached the control centre.
 *
 * `reported_at` is stamped by the app at submit time; rows filed before that
 * existed (or by a client that omitted it) still carry `synced_at` — the
 * arrival instant the server itself observed — so the chain falls through to it
 * before `createdAt`. Without `synced_at` in the chain those rows would show an
 * empty "زمان ارسال" and sort to the bottom of the queue.
 */
const REPORTED_AT_EXPR: Document = {
	$ifNull: ["$reported_at", { $ifNull: ["$synced_at", "$createdAt"] }],
};

const REPORT_SHAPE: Document = {
	// Occurrence first, exactly as the accident branch keys off
	// `date_of_accident`. One date filter over a merged list has to mean one thing:
	// if this were `reported_at` a supervisor reading "3 October" would get
	// *when it happened* for accidents and *when it was filed* for reports, and
	// compare the two halves of one column. `occurred_at` is the date the form's
	// own question produced; `reported_at` is when it reached us, and `createdAt`
	// is the last resort for rows that have neither.
	//
	// Nothing populates `occurred_at` yet, so this changes nothing today and every
	// row still lands on `reported_at` — but it makes the filter mean one thing the
	// day forms start asking for it.
	sort_at: {
		$ifNull: ["$occurred_at", REPORTED_AT_EXPR],
	},
	occurred_at: "$occurred_at",
	reported_at: REPORTED_AT_EXPR,
	source: "incident_report",
	// A report always has a form, but `$toString` on a missing value errors, so the
	// conditional keeps a hand-inserted legacy row from failing the whole pipeline.
	group_key: {
		$cond: [
			{ $ifNull: ["$form_definition_id", false] },
			{ $toString: "$form_definition_id" },
			null,
		],
	},
	group_title: { $ifNull: ["$form_title", null] },
	group_icon: { $ifNull: ["$form_icon", null] },
};

const ACCIDENT_SHAPE: Document = {
	sort_at: {
		$ifNull: ["$date_of_accident", { $ifNull: ["$synced_at", "$createdAt"] }],
	},
	occurred_at: "$date_of_accident",
	reported_at: REPORTED_AT_EXPR,
	source: "accident",
	group_key: ACCIDENT_GROUP_KEY,
	group_title: "تصادف",
	group_icon: null,
};

/** Filters that differ per collection, because the fields differ. */
const branchMatches = (filters: OversightRowFilters) => {
	const { groupKeys } = filters;
	const reportMatch: Document = {};
	const accidentMatch: Document = {};

	if (groupKeys?.length) {
		const formIds = groupKeys.filter((key) => key !== ACCIDENT_GROUP_KEY);
		const wantsAccidents = groupKeys.includes(ACCIDENT_GROUP_KEY);

		if (formIds.length) {
			reportMatch["form_definition_id"] = { $in: ids(formIds) };
		} else {
			// No form was selected, only accidents — so the report side has to be
			// closed off. Said on `form_definition_id` rather than `_id` so the
			// branch says *why* it is empty.
			reportMatch["form_definition_id"] = { $in: [] as ObjectId[] };
		}

		if (wantsAccidents) {
			Object.assign(accidentMatch, {});
		} else {
			Object.assign(accidentMatch, matchNothing);
		}
	}

	// Accident type and collision live only on the accident collection, so the
	// report branch is closed rather than left matching every report.
	const accidentOnlyClauses: Document[] = [];
	if (filters.accidentTypes?.length) {
		accidentOnlyClauses.push({
			$in: [
				{
					$trim: {
						input: {
							$replaceAll: {
								input: { $ifNull: ["$type.name", ""] },
								find: " در صحنه",
								replacement: "",
							},
						},
					},
				},
				filters.accidentTypes,
			],
		});
	}
	if (filters.collisionTypes?.length) {
		accidentOnlyClauses.push({
			$in: [
				{
					$trim: {
						input: { $ifNull: ["$collision_type.name", ""] },
					},
				},
				filters.collisionTypes,
			],
		});
	}
	if (accidentOnlyClauses.length) {
		reportMatch["form_definition_id"] = { $in: [] as ObjectId[] };
		accidentMatch.$expr = accidentOnlyClauses.length === 1
			? accidentOnlyClauses[0]
			: { $and: accidentOnlyClauses };
	}

	return { reportMatch, accidentMatch };
};

const tolerantDirection = (value: string): string =>
	value.split(/\s+/).filter(Boolean).map((word) =>
		escapeRegex(word)
			.replace(/[یي]/g, "[یي]")
			.replace(/[کك]/g, "[کك]")
	).join("\\s*");

/**
 * Regex for a canonical freeway direction. Stored values are free text:
 * mobile writes `origin - destination`, QA snapshots write `A به B`.
 * The pair is fixed to the two ends of the patrol freeway; the separator
 * accepts the spellings already present in stored rows.
 */
export const directionPattern = (direction: "WEST" | "EAST"): string => {
	const [from, to] = direction === "WEST"
		? ["اهواز", "بندر امام"]
		: ["بندر امام", "اهواز"];
	return `${tolerantDirection(from)}\\s*(?:به|تا|-|–|—)\\s*${
		tolerantDirection(to)
	}`;
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

const normalizeNumberExpression = (): Document => {
	let value: Document = {
		$toString: { $ifNull: ["$report_id", { $ifNull: ["$serial", ""] }] },
	};
	for (let digit = 0; digit < 10; digit++) {
		for (const alphabet of [PERSIAN_DIGITS, ARABIC_DIGITS]) {
			value = {
				$replaceAll: {
					input: value,
					find: alphabet[digit],
					replacement: String(digit),
				},
			};
		}
	}
	for (const [find, replacement] of [["ي", "ی"], ["ك", "ک"], ["\u200c", " "]]) {
		value = { $replaceAll: { input: value, find, replacement } };
	}
	return { $trim: { input: { $toLower: value } } };
};

const normalizeNumberStage: Document = {
	$addFields: {
		report_number_norm: normalizeNumberExpression(),
	},
};

/**
 * The union stages on their own, so a caller can put something between the union
 * and the match. The two matches exist because each branch is narrowed
 * separately — `groupKeys` can mean "only accidents" or "only this form", and one
 * of the two sides has to be closed off.
 */
const unionPrelude = (
	reportMatch: Document = {},
	accidentMatch: Document = {},
): Document[] => [
	{ $match: reportMatch },
	{ $addFields: REPORT_SHAPE },
	{
		$unionWith: {
			coll: "accident",
			pipeline: [{ $match: accidentMatch }, {
				$addFields: ACCIDENT_SHAPE,
			}],
		},
	},
];

/**
 * The local-day window over `sort_at`, as a whole match clause.
 *
 * Local days, via the same `moment`/`startOf`/`endOf` shape every chart analytics
 * act uses. A UTC day would answer a different question than the officer asked:
 * in Tehran (UTC+3:30) a `2026-10-03` filter built in UTC drops every report
 * filed before 03:30 that morning and quietly keeps the next morning's.
 *
 * `{}` when neither bound is given, so a caller can test for emptiness instead
 * of merging an empty object into its query.
 */
const localDayRange = (from?: string, to?: string): Document => {
	const range: Document = {};
	if (from) range.$gte = moment(from).startOf("day").toDate();
	// A bare `new Date(dateTo)` is midnight, which would silently exclude every
	// report later that same day.
	if (to) range.$lte = moment(to).endOf("day").toDate();
	return range;
};

const sortAtRange = (dateFrom?: string, dateTo?: string): Document => {
	const range = localDayRange(dateFrom, dateTo);
	return Object.keys(range).length ? { sort_at: range } : {};
};

/** Filters both collections share, applied once after the union. */
const sharedMatch = (filters: OversightRowFilters): Document => {
	const match: Document = {};

	if (filters.syncStatus?.length) {
		match["sync_status"] = { $in: filters.syncStatus };
	}
	if (filters.officerIds?.length) {
		match["officer._id"] = { $in: ids(filters.officerIds) };
	}
	if (filters.appVersions?.length) {
		match["submitted_from.app_version"] = { $in: filters.appVersions };
	}

	if (filters.dateFrom || filters.dateTo) {
		Object.assign(match, sortAtRange(filters.dateFrom, filters.dateTo));
	}
	if (filters.sendFrom || filters.sendTo) {
		match["reported_at"] = localDayRange(filters.sendFrom, filters.sendTo);
	}
	if (filters.geometry) {
		match["location"] = { $geoWithin: { $geometry: filters.geometry } };
	}
	if (filters.numberTokens?.length) {
		const expressions = filters.numberTokens.map((token) => ({
			$regexMatch: {
				input: "$report_number_norm",
				regex: escapeRegex(token),
				options: "i",
			},
		}));
		match.$expr = expressions.length === 1
			? expressions[0]
			: { $and: expressions };
	}

	// Both of these want a `$or`, and one object cannot hold two keys of the same
	// name — so they are collected first and combined under a single `$and` when
	// both are present, rather than one silently overwriting the other.
	const orGroups: Document[][] = [];

	if (filters.unlinkedOnly) {
		orGroups.push([
			{ organization: { $exists: false } },
			{ organization: null },
			{ "organization._id": { $exists: false } },
			{ "organization._id": null },
		]);
	}

	if (filters.search?.trim()) {
		const pattern = {
			$regex: escapeRegex(filters.search.trim()),
			$options: "i",
		};
		orGroups.push([
			{ report_id: pattern },
			{ description: pattern },
			{ group_title: pattern },
		]);
	}

	if (filters.travelDirection) {
		const pattern = directionPattern(filters.travelDirection);
		orGroups.push([
			{
				travel_direction: { $regex: pattern, $options: "i" },
			},
			{
				dynamic_answers: {
					$elemMatch: {
						question_key: { $regex: "(^|\\.)direction$" },
						$or: [
							{ value: { $regex: pattern, $options: "i" } },
							{ answer_name: { $regex: pattern, $options: "i" } },
						],
					},
				},
			},
		]);
	}

	if (filters.reviewStatus?.length) {
		if (filters.reviewStatus.includes("submitted")) {
			// Legacy rows written before review_status existed are submitted rows
			// too — the console already labels a missing status as «ثبت‌شده».
			orGroups.push([
				{ review_status: { $in: filters.reviewStatus } },
				{ review_status: { $exists: false } },
				{ review_status: null },
			]);
		} else {
			match["review_status"] = { $in: filters.reviewStatus };
		}
	}

	if (orGroups.length === 1) match.$or = orGroups[0];
	else if (orGroups.length > 1) {
		match.$and = orGroups.map((group) => ({ $or: group }));
	}

	return match;
};

/**
 * Every stage that decides *which* documents are in scope: the union, the
 * server-enforced scope, and every filter the console can combine.
 *
 * The list and the statistics share this builder rather than each assembling its
 * own, because the reconciliation property — the officer table adding up to the
 * list above it — holds only while both sides admit exactly the same rows. A
 * second implementation of the filter would drift, and a reviewer filtering by
 * `returned` would see counts for a population they cannot see.
 */
export const oversightMatchStages = (
	scope: Document,
	filters: OversightRowFilters,
): Document[] => {
	const { reportMatch, accidentMatch } = branchMatches(filters);

	return [
		...unionPrelude(reportMatch, accidentMatch),
		...(filters.numberTokens?.length ? [normalizeNumberStage] : []),
		// `$and`, never a merge: both the scope and `sharedMatch` may carry their
		// own `$or`, and one object cannot hold two keys of the same name.
		{ $match: { $and: [scope, sharedMatch(filters)] } },
	];
};

/**
 * Build the merged query.
 *
 * `$unionWith` rather than two `gets` acts because pagination of a union cannot be
 * assembled from two independent `page`/`limit` queries — `total` would be wrong
 * and pages would overlap.
 */
export const buildOversightPipeline = ({
	scope,
	filters,
}: {
	scope: Document;
	filters: OversightFilters;
}): Document[] => {
	// Floored here as well as in the act: `$skip` takes an integer, and a
	// fractional one is a server error rather than a page.
	const skip = Math.max(0, Math.floor((filters.page - 1) * filters.limit));
	const queueSort = filters.sort === "queue";

	return [
		...oversightMatchStages(scope, filters),
		{
			$facet: {
				rows: [
					...(queueSort ? [queueOrderStage] : []),
					{
						$sort: queueSort
							? { queue_order: 1, _id: -1 }
							: { sort_at: -1, _id: -1 },
					},
					{ $skip: skip },
					{ $limit: filters.limit },
					{ $project: ROW_PROJECTION },
				],
				total: [{ $count: "n" }],
			},
		},
	];
};

const QUEUE_WAITING_STATUSES = ["submitted", "under_review", "returned"];

/**
 * Queue order: rows still waiting on the reviewer come first, oldest submission
 * first so the longest-waiting case is worked next; finished rows follow, newest
 * first. Rows without a status are waiting — they are submitted legacy rows.
 *
 * The key stays a scalar so ascending `$sort` can order both bands: waiting
 * rows use the epoch itself (oldest first), finished rows use a base above any
 * submission date minus the epoch (newest first), which places every finished
 * row after every waiting row.
 */
const QUEUE_DONE_BASE = 9_000_000_000_000_000;

const queueOrderStage: Document = {
	$addFields: {
		queue_order: {
			$cond: [
				{
					$in: [
						{ $ifNull: ["$review_status", "submitted"] },
						QUEUE_WAITING_STATUSES,
					],
				},
				{ $toLong: REPORTED_AT_EXPR },
				{
					$subtract: [
						QUEUE_DONE_BASE,
						{
							$toLong: REPORTED_AT_EXPR,
						},
					],
				},
			],
		},
	},
};

/** What a map point needs: enough to draw, select and tone it without a join. */
export const MAP_POINT_PROJECTION: Document = {
	_id: 1,
	source: 1,
	report_id: 1,
	serial: 1,
	group_key: 1,
	group_title: 1,
	group_icon: 1,
	location: 1,
	review_status: 1,
	sync_status: 1,
	"type._id": 1,
	"type.name": 1,
	has_facility_damage: {
		$cond: [
			{ $eq: ["$source", "accident"] },
			{
				$gt: [
					{
						$size: {
							$ifNull: ["$facility_damage_dtos", []],
						},
					},
					0,
				],
			},
			false,
		],
	},
};

/**
 * Located, non-sync-rejected points for the same population the list is
 * filtering. Reuses `oversightMatchStages` so geometry, dates and status can
 * never disagree between the table and the map.
 */
export const mapPointsPipeline = (
	scope: Document,
	filters: OversightRowFilters,
): Document[] => [
	...oversightMatchStages(scope, filters),
	{
		$match: {
			sync_status: { $ne: "rejected" },
			"location.coordinates.0": { $exists: true },
		},
	},
	{ $sort: { sort_at: -1, _id: -1 } },
	{ $project: MAP_POINT_PROJECTION },
];

/** Count of the unfiltered mode scope behind «کل گزارش‌ها». */
export const scopeCountPipeline = (
	scope: Document,
	filters: OversightRowFilters,
): Document[] => [...oversightMatchStages(scope, filters), { $count: "n" }];

/**
 * Counts per review status for the same population the list is filtering, but
 * ignoring the selected status — a tab must keep showing how many rows sit in
 * the other tabs while one is selected.
 */
export const statusCountsPipeline = (
	scope: Document,
	filters: OversightRowFilters,
): Document[] => {
	const withoutStatus: OversightRowFilters = { ...filters };
	delete withoutStatus.reviewStatus;

	return [
		...oversightMatchStages(scope, withoutStatus),
		{
			$group: {
				_id: { $ifNull: ["$review_status", "submitted"] },
				n: { $sum: 1 },
			},
		},
	];
};
