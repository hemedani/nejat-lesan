import type { Document } from "@deps";
import moment from "npm:jalali-moment";
import {
	ANALYSIS_COLLISIONS,
	ANALYSIS_KEYS,
	type AnalysisKey,
	canonicalCargo,
	canonicalCollision,
	canonicalLighting,
	canonicalSeverity,
	canonicalVehicle,
	canonicalWeather,
} from "./analysisConstants.ts";

export type AnalysisPeriodUnit = "month" | "year";

export type AnalysisRequestFilters = {
	analysis: AnalysisKey;
	period: AnalysisPeriodUnit;
	impact: string;
	organizationId?: string;
	dateFrom?: string;
	dateTo?: string;
	sendFrom?: string;
	sendTo?: string;
	number?: string;
	type?: "damage" | "crash";
	status?: "approved" | "completed";
	severity?: string;
	collision?: string;
	officerIds?: string[];
	travelDirection?: "WEST" | "EAST";
	lighting?: string;
	weather?: string;
	vehicle?: string;
	cargo?: string;
	holidays: string[];
};

export const ANALYSIS_DATE_ERROR =
	"تاریخ نامعتبر است؛ تاریخ شمسی را با قالب سال/ماه/روز وارد کنید.";
export const ANALYSIS_RANGE_ERROR = "تاریخ شروع نباید پس از تاریخ پایان باشد.";
export const ANALYSIS_HOLIDAY_ERROR =
	"حداقل یک تاریخ در فهرست تعطیلات نامعتبر است.";
export const ANALYSIS_FILTER_ERROR = "مقدار فیلتر نامعتبر است.";

const ISO_CIVIL_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ANALYSIS_KEY_SET = new Set<string>(ANALYSIS_KEYS);
const COLLISION_SET = new Set<string>(ANALYSIS_COLLISIONS);

/**
 * A real Gregorian civil date in `YYYY-MM-DD`, not just a matching shape:
 * strict parsing rejects `2026-02-30` and any time/Z suffix.
 */
export const isIsoCivilDate = (value: unknown): value is string => {
	if (typeof value !== "string" || !ISO_CIVIL_DATE.test(value)) return false;
	const parsed = moment(value, "YYYY-MM-DD", true);
	return parsed.isValid() && parsed.format("YYYY-MM-DD") === value;
};

const invalidFilter = (): never => {
	throw new Error(ANALYSIS_FILTER_ERROR);
};

const isAnalysisKey = (value: unknown): value is AnalysisKey =>
	typeof value === "string" && ANALYSIS_KEY_SET.has(value);

const periodValue = (value: unknown): AnalysisPeriodUnit => {
	if (value === undefined) return "month";
	if (value === "month" || value === "year") return value;
	return invalidFilter();
};

const impactValue = (value: unknown): string => {
	if (value === undefined) return "all";
	if (typeof value !== "string") return invalidFilter();
	const trimmed = value.trim();
	if (trimmed === "all" || COLLISION_SET.has(trimmed)) return trimmed;
	return invalidFilter();
};

const readDate = (
	set: Record<string, unknown>,
	key: string,
): string | undefined => {
	const value = set[key];
	if (value === undefined) return undefined;
	if (!isIsoCivilDate(value)) throw new Error(ANALYSIS_DATE_ERROR);
	return value;
};

const assertOrderedRange = (from?: string, to?: string): void => {
	if (from && to && from > to) throw new Error(ANALYSIS_RANGE_ERROR);
};

const canonicalValue = (
	set: Record<string, unknown>,
	key: string,
	canonicalize: (value: unknown) => string | null,
): string | undefined => {
	const value = set[key];
	if (value === undefined) return undefined;
	if (typeof value !== "string") return invalidFilter();
	const canonical = canonicalize(value.trim());
	if (!canonical) return invalidFilter();
	return canonical;
};

const officerIdsValue = (value: unknown): string[] | undefined => {
	if (!Array.isArray(value)) return undefined;
	const seen = new Set<string>();
	const ids: string[] = [];
	for (const item of value) {
		if (typeof item !== "string") continue;
		const trimmed = item.trim();
		if (!trimmed || seen.has(trimmed)) continue;
		seen.add(trimmed);
		ids.push(trimmed);
	}
	return ids.length ? ids : undefined;
};

const holidaysValue = (value: unknown): string[] => {
	if (value === undefined) return [];
	if (!Array.isArray(value)) throw new Error(ANALYSIS_HOLIDAY_ERROR);
	const holidays: string[] = [];
	for (const entry of value) {
		if (!isIsoCivilDate(entry)) {
			throw new Error(ANALYSIS_HOLIDAY_ERROR);
		}
		if (!holidays.includes(entry)) holidays.push(entry);
	}
	return holidays;
};

export const prepareAnalysisFilters = (
	set: Record<string, unknown>,
): AnalysisRequestFilters => {
	if (!isAnalysisKey(set.analysis)) return invalidFilter();

	const filters: AnalysisRequestFilters = {
		analysis: set.analysis,
		period: periodValue(set.period),
		impact: impactValue(set.impact),
		holidays: holidaysValue(set.holidays),
	};

	if (typeof set.organizationId === "string") {
		filters.organizationId = set.organizationId;
	}

	const dateFrom = readDate(set, "dateFrom");
	const dateTo = readDate(set, "dateTo");
	assertOrderedRange(dateFrom, dateTo);
	if (dateFrom !== undefined) filters.dateFrom = dateFrom;
	if (dateTo !== undefined) filters.dateTo = dateTo;

	const sendFrom = readDate(set, "sendFrom");
	const sendTo = readDate(set, "sendTo");
	assertOrderedRange(sendFrom, sendTo);
	if (sendFrom !== undefined) filters.sendFrom = sendFrom;
	if (sendTo !== undefined) filters.sendTo = sendTo;

	if (typeof set.number === "string") {
		const number = set.number.trim();
		if (number) filters.number = number;
	}

	const type = set.type;
	if (type !== undefined) {
		if (type === "damage" || type === "crash") filters.type = type;
		else throw new Error(ANALYSIS_FILTER_ERROR);
	}

	const status = set.status;
	if (status !== undefined) {
		if (status === "approved" || status === "completed") {
			filters.status = status;
		} else throw new Error(ANALYSIS_FILTER_ERROR);
	}

	const severity = canonicalValue(set, "severity", canonicalSeverity);
	if (severity !== undefined) filters.severity = severity;
	const collision = canonicalValue(set, "collision", canonicalCollision);
	if (collision !== undefined) filters.collision = collision;
	const lighting = canonicalValue(set, "lighting", canonicalLighting);
	if (lighting !== undefined) filters.lighting = lighting;
	const weather = canonicalValue(set, "weather", canonicalWeather);
	if (weather !== undefined) filters.weather = weather;
	const vehicle = canonicalValue(set, "vehicle", canonicalVehicle);
	if (vehicle !== undefined) filters.vehicle = vehicle;
	const cargo = canonicalValue(set, "cargo", canonicalCargo);
	if (cargo !== undefined) filters.cargo = cargo;

	const officerIds = officerIdsValue(set.officerIds);
	if (officerIds) filters.officerIds = officerIds;

	if (set.travelDirection === "WEST" || set.travelDirection === "EAST") {
		filters.travelDirection = set.travelDirection;
	}

	return filters;
};

/**
 * The read-only analysis population: the caller's scope, finished review rows
 * only, and rows with a real `date_of_accident`. Always an `$and` so a scope
 * carrying its own `$or` composes without overwriting.
 */
export const analysisBaseMatch = (
	scope: Record<string, unknown>,
): Document => {
	const terms: Document[] = [];
	if (Object.keys(scope).length) terms.push(scope);
	terms.push({ review_status: { $in: ["approved", "completed"] } });
	terms.push({ date_of_accident: { $type: "date" } });
	return { $and: terms };
};
