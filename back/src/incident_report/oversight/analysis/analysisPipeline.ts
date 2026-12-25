import { type Document, ObjectId } from "@deps";
import moment from "npm:jalali-moment";
import {
	CARGO_VEHICLE_TYPES,
	cargoFilterValues,
	collisionFilterValues,
	lightingFilterValues,
	severityFilterValues,
	vehicleFilterValues,
	weatherFilterValues,
} from "./analysisConstants.ts";
import {
	ANALYSIS_FILTER_ERROR,
	type AnalysisRequestFilters,
} from "./analysisFilters.ts";
import { normalizeNumberTokens } from "../filterValues.ts";
import { directionPattern } from "../pipeline.ts";

const ids = (values: string[]): ObjectId[] =>
	values.filter((value) => ObjectId.isValid(value)).map((value) =>
		new ObjectId(value)
	);

/** Literal regex text, matching the oversight pipeline's search treatment. */
const escapeRegex = (term: string): string =>
	term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Inclusive local-day range, matching the oversight pipeline's date filter. */
const localDayRange = (from?: string, to?: string): Document => {
	const range: Document = {};
	if (from) range.$gte = moment(from).startOf("day").toDate();
	if (to) range.$lte = moment(to).endOf("day").toDate();
	return range;
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/**
 * Mirrors `normalizeNumberExpression` in the oversight pipeline so the search
 * term and the stored report number agree on digits, letters and ZWNJ.
 */
export const analysisNumberExpression = (): Document => {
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
	for (
		const [find, replacement] of [["ي", "ی"], ["ك", "ک"], ["\u200c", " "]]
	) {
		value = { $replaceAll: { input: value, find, replacement } };
	}
	return { $trim: { input: { $toLower: value } } };
};

export const tehranCivilDate = (): Document => ({
	$dateToString: {
		format: "%Y-%m-%d",
		date: "$date_of_accident",
		timezone: "Asia/Tehran",
	},
});

export const analysisMatch = (
	filters: AnalysisRequestFilters,
	base: Document,
): Document => {
	const clauses: Document[] = [];
	const exprClauses: Document[] = [];

	if (filters.dateFrom || filters.dateTo) {
		clauses.push({
			date_of_accident: localDayRange(filters.dateFrom, filters.dateTo),
		});
	}
	if (filters.sendFrom || filters.sendTo) {
		clauses.push({
			reported_at: localDayRange(filters.sendFrom, filters.sendTo),
		});
	}

	if (filters.number) {
		for (const token of normalizeNumberTokens(filters.number)) {
			exprClauses.push({
				$regexMatch: {
					input: "$report_number_norm",
					regex: escapeRegex(token),
					options: "i",
				},
			});
		}
	}
	if (filters.type) {
		exprClauses.push({
			$eq: [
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
				filters.type === "damage",
			],
		});
	}

	if (filters.status) {
		clauses.push({ review_status: filters.status });
	}
	if (filters.severity) {
		clauses.push({
			"type.name": { $in: severityFilterValues(filters.severity) },
		});
	}
	if (filters.collision) {
		clauses.push({
			"collision_type.name": {
				$in: collisionFilterValues(filters.collision),
			},
		});
	}
	if (filters.officerIds?.length) {
		clauses.push({ "officer._id": { $in: ids(filters.officerIds) } });
	}
	if (filters.travelDirection) {
		const pattern = directionPattern(filters.travelDirection);
		clauses.push({
			$or: [
				{
					travel_direction: {
						$regex: pattern,
						$options: "i",
					},
				},
				{
					dynamic_answers: {
						$elemMatch: {
							question_key: { $regex: "(^|\\.)direction$" },
							$or: [
								{
									value: {
										$regex: pattern,
										$options: "i",
									},
								},
								{
									answer_name: {
										$regex: pattern,
										$options: "i",
									},
								},
							],
						},
					},
				},
			],
		});
	}
	if (filters.lighting) {
		clauses.push({
			"light_status.name": {
				$in: lightingFilterValues(filters.lighting),
			},
		});
	}
	if (filters.weather) {
		clauses.push({
			"air_statuses.name": {
				$in: weatherFilterValues(filters.weather),
			},
		});
	}
	if (filters.vehicle) {
		const values = vehicleFilterValues(filters.vehicle);
		clauses.push({
			$or: [
				{
					"vehicle_dtos.vehicle_type.name": { $in: values },
				},
				{
					dynamic_answers: {
						$elemMatch: {
							question_key: {
								$regex: "(^|\\.)vehicleType$",
							},
							$or: [
								{ value: { $in: values } },
								{ answer_name: { $in: values } },
							],
						},
					},
				},
			],
		});
	}
	if (filters.cargo) {
		const values = cargoFilterValues(filters.cargo);
		const eligibleRaw = CARGO_VEHICLE_TYPES.flatMap((type) =>
			vehicleFilterValues(type)
		);
		clauses.push({
			$and: [
				{
					dynamic_answers: {
						$elemMatch: {
							question_key: { $regex: "(^|\\.)cargo$" },
							$or: [
								{ value: { $in: values } },
								{ answer_name: { $in: values } },
							],
						},
					},
				},
				{
					$or: [
						{
							"vehicle_dtos.vehicle_type.name": {
								$in: eligibleRaw,
							},
						},
						{
							dynamic_answers: {
								$elemMatch: {
									question_key: {
										$regex: "(^|\\.)vehicleType$",
									},
									$or: [
										{ value: { $in: eligibleRaw } },
										{ answer_name: { $in: eligibleRaw } },
									],
								},
							},
						},
					],
				},
			],
		});
	}

	if (exprClauses.length) {
		clauses.push({
			$expr: exprClauses.length === 1
				? exprClauses[0]
				: { $and: exprClauses },
		});
	}

	return { $and: [base, ...clauses] };
};

export const analysisGroupStage = (
	filters: AnalysisRequestFilters,
): Document => {
	const date = tehranCivilDate();
	switch (filters.analysis) {
		case "holiday":
		case "count":
			return { $group: { _id: date, n: { $sum: 1 } } };
		case "hour":
			return {
				$group: {
					_id: {
						day: {
							$dayOfWeek: {
								date: "$date_of_accident",
								timezone: "Asia/Tehran",
							},
						},
						hour: {
							$hour: {
								date: "$date_of_accident",
								timezone: "Asia/Tehran",
							},
						},
					},
					n: { $sum: 1 },
				},
			};
		case "collision":
			return {
				$group: { _id: "$collision_type.name", n: { $sum: 1 } },
			};
		case "severity":
			return { $group: { _id: "$type.name", n: { $sum: 1 } } };
		case "fatal":
			return {
				$group: {
					_id: { date, severity: "$type.name" },
					n: { $sum: 1 },
				},
			};
		case "night":
			return {
				$group: {
					_id: { date, light: "$light_status.name" },
					n: { $sum: 1 },
				},
			};
		case "impact":
			return {
				$group: {
					_id: { date, collision: "$collision_type.name" },
					n: { $sum: 1 },
				},
			};
		default:
			throw new Error(ANALYSIS_FILTER_ERROR);
	}
};

export const buildAnalysisPipeline = (
	filters: AnalysisRequestFilters,
	base: Document,
): Document[] => [
	...(filters.number
		? [{
			$addFields: {
				report_number_norm: analysisNumberExpression(),
			},
		}]
		: []),
	{ $match: analysisMatch(filters, base) },
	analysisGroupStage(filters),
];

export const baseBoundsPipeline = (base: Document): Document[] => [
	{ $match: base },
	{
		$group: {
			_id: null,
			min: { $min: tehranCivilDate() },
			max: { $max: tehranCivilDate() },
		},
	},
];
