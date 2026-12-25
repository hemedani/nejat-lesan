import type { OversightRowFilters } from "./pipeline.ts";

export type OversightGeometry = {
	type: "Polygon";
	coordinates: number[][][];
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

const toAsciiDigits = (value: string): string => {
	let result = "";
	for (const char of value) {
		const persian = PERSIAN_DIGITS.indexOf(char);
		if (persian !== -1) {
			result += String(persian);
			continue;
		}
		const arabic = ARABIC_DIGITS.indexOf(char);
		if (arabic !== -1) {
			result += String(arabic);
			continue;
		}
		result += char;
	}
	return result;
};

export const normalizeReportNumber = (value: string): string =>
	toAsciiDigits(value ?? "")
		.replaceAll("ي", "ی")
		.replaceAll("ك", "ک")
		.replaceAll("\u200c", " ")
		.toLowerCase()
		.trim();

export const normalizeNumberTokens = (raw: string): string[] =>
	normalizeReportNumber(raw ?? "").split(/\s+/).filter(Boolean);

export const normalizeAccidentType = (value: string): string =>
	(value ?? "").replace(" در صحنه", "").trim();

const GEOMETRY_ERROR = "محدوده انتخابی معتبر نیست.";

const validCoordinate = (coordinate: unknown): boolean => {
	if (!Array.isArray(coordinate) || coordinate.length !== 2) return false;
	const [lng, lat] = coordinate;
	if (
		typeof lng !== "number" || !Number.isFinite(lng) ||
		typeof lat !== "number" || !Number.isFinite(lat)
	) {
		return false;
	}
	return lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90;
};

export function assertValidGeometryFilter(
	geometry: unknown,
): asserts geometry is OversightGeometry {
	const candidate = geometry as {
		type?: unknown;
		coordinates?: unknown;
	} | null;
	if (
		!candidate || typeof candidate !== "object" ||
		candidate.type !== "Polygon" ||
		!Array.isArray(candidate.coordinates) ||
		candidate.coordinates.length === 0
	) {
		throw new Error(GEOMETRY_ERROR);
	}

	for (const ring of candidate.coordinates) {
		if (!Array.isArray(ring) || ring.length < 4) {
			throw new Error(GEOMETRY_ERROR);
		}
		for (const coordinate of ring) {
			if (!validCoordinate(coordinate)) throw new Error(GEOMETRY_ERROR);
		}
		const first = ring[0] as number[];
		const last = ring[ring.length - 1] as number[];
		if (first[0] !== last[0] || first[1] !== last[1]) {
			throw new Error(GEOMETRY_ERROR);
		}
	}
}

const text = (value: unknown): string | undefined =>
	typeof value === "string" ? value : undefined;

const list = (value: unknown): string[] | undefined =>
	Array.isArray(value)
		? value.filter((item): item is string => typeof item === "string")
		: undefined;

export const prepareOversightFilters = (
	set: Record<string, unknown>,
): OversightRowFilters => {
	const filters: OversightRowFilters = {};

	const dateFrom = text(set.dateFrom);
	if (dateFrom !== undefined) filters.dateFrom = dateFrom;
	const dateTo = text(set.dateTo);
	if (dateTo !== undefined) filters.dateTo = dateTo;

	const groupKeys = list(set.groupKeys);
	if (groupKeys !== undefined) filters.groupKeys = groupKeys;
	const syncStatus = list(set.syncStatus);
	if (syncStatus !== undefined) filters.syncStatus = syncStatus;
	const reviewStatus = list(set.reviewStatus);
	if (reviewStatus !== undefined) filters.reviewStatus = reviewStatus;
	const officerIds = list(set.officerIds);
	if (officerIds !== undefined) filters.officerIds = officerIds;
	const appVersions = list(set.appVersions);
	if (appVersions !== undefined) filters.appVersions = appVersions;

	if (typeof set.unlinkedOnly === "boolean") {
		filters.unlinkedOnly = set.unlinkedOnly;
	}
	const search = text(set.search);
	if (search !== undefined) filters.search = search;

	if (typeof set.number === "string") {
		const tokens = normalizeNumberTokens(set.number);
		if (tokens.length) filters.numberTokens = tokens;
	}

	const accidentTypes = list(set.accidentTypes)
		?.map(normalizeAccidentType)
		.filter(Boolean);
	if (accidentTypes?.length) filters.accidentTypes = accidentTypes;

	const collisionTypes = list(set.collisionTypes)
		?.map((value) => value.trim())
		.filter(Boolean);
	if (collisionTypes?.length) filters.collisionTypes = collisionTypes;

	if (set.travelDirection === "WEST" || set.travelDirection === "EAST") {
		filters.travelDirection = set.travelDirection;
	}

	const sendFrom = text(set.sendFrom);
	if (sendFrom !== undefined) filters.sendFrom = sendFrom;
	const sendTo = text(set.sendTo);
	if (sendTo !== undefined) filters.sendTo = sendTo;

	if (set.geometry && typeof set.geometry === "object") {
		assertValidGeometryFilter(set.geometry);
		filters.geometry = set.geometry;
	}

	return filters;
};
