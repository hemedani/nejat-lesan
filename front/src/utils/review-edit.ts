import type {
	ReportDetailDoc,
	ReportSource,
	VehicleDto,
} from "@/types/report-detail";
import type { GeoPoint, ReviewAction } from "@/types/patrol";
import {
	plateKindFromPlaqueTypeName,
	platePartsFromTuple,
	validatePlateParts,
} from "./plate.ts";


const EDITOR_LEVELS = new Set(["Manager", "Ghost", "OrgHead", "UnitHead"]);

export const isReviewEditorLevel = (level?: string): boolean =>
	!!level && EDITOR_LEVELS.has(level);

export const reviewFieldEditable = (status?: string): boolean =>
	status === "under_review";

export const reviewOfficeEditable = (status?: string): boolean =>
	status === "under_review" || status === "approved";

export type ReviewPatch = Record<string, unknown>;

export type ReviewDiffRow = {
	key: string;
	label: string;
	group: "field" | "office";
	before: string;
	after: string;
};

type KeyKind = "scalar" | "single" | "multi" | "array";

type KeySpec = {
	key: string;
	label: string;
	kind: KeyKind;
	docKey?: string;
	office?: boolean;
};

const FIELD_LABELS: Record<string, string> = {
	occurred_at: "زمان وقوع",
	date_of_accident: "تاریخ تصادف",
	location: "موقعیت مکانی",
	gps_coords: "مختصات GPS",
	gps_accuracy: "دقت مکانی",
	travel_direction: "مسیر عبور",
	kilometer: "کیلومتر",
	meter: "متر",
	dead_count: "تعداد فوتی",
	injured_count: "تعداد مجروح",
	has_witness: "دارای شاهد",
	news_number: "شماره خبر",
	police_present: "حضور پلیس",
	police_expert_name: "نام کارشناس پلیس",
	police_arrival_time: "زمان حضور پلیس",
	officer_cause_description: "شرح علت توسط مأمور",
	incident_payload: "جزئیات حادثه",
	vehicle_dtos: "وسایل نقلیه",
	pedestrian_dtos: "عابران پیاده",
	people_dtos: "افراد",
	facility_damage_dtos: "خسارات تأسیسات",
	description: "شرح",
	is_hazard: "خطرناک",
	needs_repair: "نیاز به تعمیر",
	follow_up_required: "نیاز به پیگیری",
	temporary_action: "اقدام موقت",
	laneId: "خط عبور",
	policeStationId: "کلانتری",
	croquisTypeId: "نوع کروکی",
	provinceId: "استان",
	cityId: "شهر",
	roadId: "راه",
	trafficZoneId: "منطقه ترافیکی",
	cityZoneId: "منطقه شهری",
	typeId: "نوع تصادف",
	positionId: "موقعیت",
	rulingTypeId: "نوع رأی",
	lightStatusId: "وضعیت روشنایی",
	collisionTypeId: "نوع برخورد",
	incidentSeverityId: "شدت حادثه",
	roadSituationId: "وضعیت راه",
	roadRepairTypeId: "نوع تعمیر راه",
	shoulderStatusId: "وضعیت شانه راه",
	areaUsagesIds: "کاربری منطقه",
	airStatusesIds: "وضعیت هوا",
	roadDefectsIds: "خرابی‌های راه",
	humanReasonsIds: "علل انسانی",
	vehicleReasonsIds: "علل وسیله",
	equipmentDamagesIds: "خسارات تجهیزات",
	roadSurfaceConditionsIds: "وضعیت سطح راه",
	attachmentsIds: "مستندات",
	office_notes: "توضیحات دفتر",
	sketch_series: "شماره سری کروکی",
	sketch_serial: "شماره سریال کروکی",
};

const scalarSpec = (key: string, office = false): KeySpec => ({
	key,
	label: FIELD_LABELS[key] ?? key,
	kind: "scalar",
	office,
});

const singleSpec = (
	key: string,
	docKey: string,
): KeySpec => ({
	key,
	label: FIELD_LABELS[key] ?? key,
	kind: "single",
	docKey,
});

const multiSpec = (
	key: string,
	docKey: string,
	office = false,
): KeySpec => ({
	key,
	label: FIELD_LABELS[key] ?? key,
	kind: "multi",
	docKey,
	office,
});

const arraySpec = (key: string): KeySpec => ({
	key,
	label: FIELD_LABELS[key] ?? key,
	kind: "array",
});

const ACCIDENT_SPECS: readonly KeySpec[] = [
	scalarSpec("date_of_accident"),
	scalarSpec("location"),
	scalarSpec("travel_direction"),
	scalarSpec("kilometer"),
	scalarSpec("meter"),
	scalarSpec("dead_count"),
	scalarSpec("injured_count"),
	scalarSpec("has_witness"),
	scalarSpec("news_number"),
	scalarSpec("police_present"),
	scalarSpec("police_expert_name"),
	scalarSpec("police_arrival_time"),
	scalarSpec("officer_cause_description"),
	scalarSpec("incident_payload"),
	scalarSpec("office_notes", true),
	scalarSpec("sketch_series", true),
	scalarSpec("sketch_serial", true),
	arraySpec("vehicle_dtos"),
	arraySpec("pedestrian_dtos"),
	arraySpec("people_dtos"),
	arraySpec("facility_damage_dtos"),
	singleSpec("laneId", "lane"),
	singleSpec("policeStationId", "police_station"),
	singleSpec("croquisTypeId", "croquis_type"),
	singleSpec("provinceId", "province"),
	singleSpec("cityId", "city"),
	singleSpec("roadId", "road"),
	singleSpec("trafficZoneId", "traffic_zone"),
	singleSpec("cityZoneId", "city_zone"),
	singleSpec("typeId", "type"),
	singleSpec("positionId", "position"),
	singleSpec("rulingTypeId", "ruling_type"),
	singleSpec("lightStatusId", "light_status"),
	singleSpec("collisionTypeId", "collision_type"),
	singleSpec("incidentSeverityId", "incident_severity"),
	singleSpec("roadSituationId", "road_situation"),
	singleSpec("roadRepairTypeId", "road_repair_type"),
	singleSpec("shoulderStatusId", "shoulder_status"),
	multiSpec("areaUsagesIds", "area_usages"),
	multiSpec("airStatusesIds", "air_statuses"),
	multiSpec("roadDefectsIds", "road_defects"),
	multiSpec("humanReasonsIds", "human_reasons"),
	multiSpec("vehicleReasonsIds", "vehicle_reasons"),
	multiSpec("equipmentDamagesIds", "equipment_damages"),
	multiSpec("roadSurfaceConditionsIds", "road_surface_conditions"),
	multiSpec("attachmentsIds", "attachments", true),
];

const INCIDENT_REPORT_SPECS: readonly KeySpec[] = [
	scalarSpec("occurred_at"),
	scalarSpec("location"),
	scalarSpec("gps_coords"),
	scalarSpec("gps_accuracy"),
	scalarSpec("travel_direction"),
	scalarSpec("kilometer"),
	scalarSpec("meter"),
	scalarSpec("description"),
	scalarSpec("is_hazard"),
	scalarSpec("needs_repair"),
	scalarSpec("follow_up_required"),
	scalarSpec("temporary_action"),
	scalarSpec("office_notes", true),
	singleSpec("policeStationId", "police_station"),
	singleSpec("provinceId", "province"),
	singleSpec("cityId", "city"),
	singleSpec("roadId", "road"),
	singleSpec("trafficZoneId", "traffic_zone"),
	singleSpec("cityZoneId", "city_zone"),
	singleSpec("positionId", "position"),
	singleSpec("incidentSeverityId", "incident_severity"),
	singleSpec("lightStatusId", "light_status"),
	singleSpec("roadSituationId", "road_situation"),
	singleSpec("shoulderStatusId", "shoulder_status"),
	multiSpec("roadDefectsIds", "road_defects"),
	multiSpec("equipmentDamagesIds", "equipment_damages"),
	multiSpec("airStatusesIds", "air_statuses"),
	multiSpec("roadSurfaceConditionsIds", "road_surface_conditions"),
	multiSpec("attachmentsIds", "attachments", true),
];

const specsFor = (source: ReportSource): readonly KeySpec[] =>
	source === "accident" ? ACCIDENT_SPECS : INCIDENT_REPORT_SPECS;

const cloneValue = (value: unknown): unknown => {
	if (Array.isArray(value)) return value.map(cloneValue);
	if (value instanceof Date) return new Date(value.getTime());
	if (value && typeof value === "object") {
		const output: Record<string, unknown> = {};
		for (const [key, child] of Object.entries(
			value as Record<string, unknown>,
		)) {
			output[key] = cloneValue(child);
		}
		return output;
	}
	return value;
};

export function cloneReportForDraft(
	report: ReportDetailDoc,
): ReportDetailDoc {
	return cloneValue(report) as ReportDetailDoc;
}

const isEqual = (left: unknown, right: unknown): boolean => {
	if (left === right) return true;
	if (Array.isArray(left) && Array.isArray(right)) {
		if (left.length !== right.length) return false;
		return left.every((item, index) => isEqual(item, right[index]));
	}
	if (
		left && right && typeof left === "object" && typeof right === "object"
	) {
		const leftObject = left as Record<string, unknown>;
		const rightObject = right as Record<string, unknown>;
		const leftKeys = Object.keys(leftObject);
		const rightKeys = Object.keys(rightObject);
		if (leftKeys.length !== rightKeys.length) return false;
		return leftKeys.every((key) =>
			Object.prototype.hasOwnProperty.call(rightObject, key) &&
			isEqual(leftObject[key], rightObject[key])
		);
	}
	return false;
};

const isMissingScalar = (value: unknown): boolean =>
	value === undefined || value === null || value === "";

const singleIdOf = (doc: ReportDetailDoc, docKey: string): string | undefined => {
	const ref = (doc as Record<string, unknown>)[docKey];
	if (!ref || typeof ref !== "object") return undefined;
	const id = (ref as { _id?: unknown })._id;
	if (id === undefined || id === null || id === "") return undefined;
	return String(id);
};

const multiIdsOf = (doc: ReportDetailDoc, docKey: string): string[] => {
	const list = (doc as Record<string, unknown>)[docKey];
	if (!Array.isArray(list)) return [];
	const ids: string[] = [];
	for (const row of list) {
		const id = row && typeof row === "object"
			? (row as { _id?: unknown })._id
			: undefined;
		if (id !== undefined && id !== null && id !== "") ids.push(String(id));
	}
	return ids;
};

const arrayOf = (doc: ReportDetailDoc, key: string): unknown[] => {
	const value = (doc as Record<string, unknown>)[key];
	return Array.isArray(value) ? value : [];
};

export function buildReviewPatch(
	source: ReportSource,
	baseline: ReportDetailDoc,
	draft: ReportDetailDoc,
): ReviewPatch {
	const patch: ReviewPatch = {};
	for (const spec of specsFor(source)) {
		if (spec.kind === "scalar") {
			const base = (baseline as Record<string, unknown>)[spec.key];
			const next = (draft as Record<string, unknown>)[spec.key];
			if (isMissingScalar(next)) {
				if (!isMissingScalar(base)) patch[spec.key] = null;
				continue;
			}
			if (!isEqual(base, next)) patch[spec.key] = next;
			continue;
		}
		if (spec.kind === "array") {
			const base = arrayOf(baseline, spec.key);
			const next = arrayOf(draft, spec.key);
			if (!isEqual(base, next)) patch[spec.key] = next;
			continue;
		}
		if (spec.kind === "single") {
			const docKey = spec.docKey ?? spec.key;
			const base = singleIdOf(baseline, docKey);
			const next = singleIdOf(draft, docKey);
			if (next === undefined) {
				if (base !== undefined) patch[spec.key] = null;
			} else if (next !== base) {
				patch[spec.key] = next;
			}
			continue;
		}
		const docKey = spec.docKey ?? spec.key;
		const base = multiIdsOf(baseline, docKey);
		const next = multiIdsOf(draft, docKey);
		if (!isEqual(base, next)) patch[spec.key] = next;
	}
	return patch;
}

const toCountLabel = (count: number): string =>
	`${count.toLocaleString("fa-IR")} مورد`;

const formatLocation = (value: unknown): string => {
	if (!value || typeof value !== "object") return "—";
	const point = value as { coordinates?: unknown };
	if (!Array.isArray(point.coordinates) || point.coordinates.length !== 2) {
		return "—";
	}
	const [lng, lat] = point.coordinates;
	return `${String(lat)}، ${String(lng)}`;
};

const formatScalarValue = (value: unknown): string => {
	if (value === undefined || value === null || value === "") return "—";
	if (typeof value === "boolean") return value ? "بله" : "خیر";
	if (typeof value === "number") {
		return Number.isFinite(value) ? value.toLocaleString("fa-IR") : "—";
	}
	if (typeof value === "string") return value;
	if (typeof value === "object") {
		const object = value as Record<string, unknown>;
		if (object.type === "Point" && "coordinates" in object) {
			return formatLocation(value);
		}
		if ("name" in object && object.name !== undefined) {
			return String(object.name);
		}
		try {
			return JSON.stringify(value);
		} catch {
			return String(value);
		}
	}
	return String(value);
};

const refDisplay = (doc: ReportDetailDoc, docKey: string): string => {
	const ref = (doc as Record<string, unknown>)[docKey];
	if (!ref || typeof ref !== "object") return "—";
	const value = ref as { name?: unknown; _id?: unknown };
	if (value.name !== undefined && value.name !== null && value.name !== "") {
		return String(value.name);
	}
	if (value._id !== undefined && value._id !== null && value._id !== "") {
		return String(value._id);
	}
	return "—";
};

export function reviewDiff(
	source: ReportSource,
	baseline: ReportDetailDoc,
	draft: ReportDetailDoc,
): ReviewDiffRow[] {
	const patch = buildReviewPatch(source, baseline, draft);
	const rows: ReviewDiffRow[] = [];
	for (const spec of specsFor(source)) {
		if (!(spec.key in patch)) continue;
		let before = "";
		let after = "";
		if (spec.kind === "scalar") {
			before = formatScalarValue(
				(baseline as Record<string, unknown>)[spec.key],
			);
			after = formatScalarValue(
				(draft as Record<string, unknown>)[spec.key],
			);
		} else if (spec.kind === "array") {
			before = toCountLabel(arrayOf(baseline, spec.key).length);
			after = toCountLabel(arrayOf(draft, spec.key).length);
		} else if (spec.kind === "single") {
			const docKey = spec.docKey ?? spec.key;
			before = refDisplay(baseline, docKey);
			after = refDisplay(draft, docKey);
		} else {
			const docKey = spec.docKey ?? spec.key;
			before = toCountLabel(multiIdsOf(baseline, docKey).length);
			after = toCountLabel(multiIdsOf(draft, docKey).length);
		}
		rows.push({
			key: spec.key,
			label: spec.label,
			group: spec.office ? "office" : "field",
			before,
			after,
		});
	}
	return rows;
}

export function isReviewDirty(
	source: ReportSource,
	baseline: ReportDetailDoc,
	draft: ReportDetailDoc,
): boolean {
	return Object.keys(buildReviewPatch(source, baseline, draft)).length > 0;
}

export function decisionBlockedByDirty(
	action: ReviewAction,
	dirty: boolean,
): boolean {
	return !!dirty && (action === "approve" || action === "complete");
}

export const normalizeNumberText = (value: string): string => {
	let result = "";
	for (const char of value ?? "") {
		const code = char.codePointAt(0) ?? 0;
		if (code >= 0x06f0 && code <= 0x06f9) {
			result += String(code - 0x06f0);
		} else if (code >= 0x0660 && code <= 0x0669) {
			result += String(code - 0x0660);
		} else {
			result += char;
		}
	}
	return result;
};

const parseNumberText = (value: string): number | undefined => {
	const text = normalizeNumberText(value ?? "").trim();
	if (!text) return undefined;
	if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(text)) return undefined;
	const number = Number(text);
	return Number.isFinite(number) ? number : undefined;
};

const isFiniteNumber = (value: unknown): value is number =>
	typeof value === "number" && Number.isFinite(value);

const isPoint = (value: unknown): value is GeoPoint => {
	if (!value || typeof value !== "object") return false;
	const point = value as { type?: unknown; coordinates?: unknown };
	if (point.type !== "Point" || !Array.isArray(point.coordinates)) {
		return false;
	}
	if (point.coordinates.length !== 2) return false;
	const [lng, lat] = point.coordinates;
	if (!isFiniteNumber(lng) || !isFiniteNumber(lat)) return false;
	return lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90;
};

export function parseLocationInput(
	latText: string,
	lngText: string,
): { point?: GeoPoint; error?: string } {
	const lat = parseNumberText(latText);
	const lng = parseNumberText(lngText);
	if (
		lat === undefined || lng === undefined ||
		lat < -90 || lat > 90 || lng < -180 || lng > 180
	) {
		return { error: "مختصات مکانی نامعتبر است" };
	}
	return { point: { type: "Point", coordinates: [lng, lat] } };
}

export function parseKilometerInput(
	kilometerText: string,
	meterText = "",
): { kilometer?: number; meter?: number; error?: string } {
	const kmRaw = normalizeNumberText(kilometerText ?? "").trim();
	const meterRaw = normalizeNumberText(meterText ?? "").trim();
	if (!kmRaw && !meterRaw) return {};
	if (!kmRaw) return { error: "کیلومتر نامعتبر است" };

	let kilometer: number;
	let meter: number;

	if (kmRaw.includes("+")) {
		const parts = kmRaw.split("+");
		if (parts.length !== 2) return { error: "کیلومتر نامعتبر است" };
		const [kmPart, meterPart] = parts.map((part) => part.trim());
		if (!/^\d+$/.test(kmPart) || !/^\d+$/.test(meterPart)) {
			return { error: "کیلومتر نامعتبر است" };
		}
		kilometer = Number(kmPart);
		meter = Number(meterPart);
	} else if (kmRaw.includes(".")) {
		const parts = kmRaw.split(".");
		if (parts.length !== 2) return { error: "کیلومتر نامعتبر است" };
		const [kmPart, fraction] = parts;
		if (!/^\d+$/.test(kmPart) || !/^\d*$/.test(fraction)) {
			return { error: "کیلومتر نامعتبر است" };
		}
		kilometer = Number(kmPart);
		meter = Math.min(
			999,
			Math.round(Number(`0.${fraction || "0"}`) * 1000),
		);
	} else {
		if (!/^\d+$/.test(kmRaw)) return { error: "کیلومتر نامعتبر است" };
		kilometer = Number(kmRaw);
		if (meterRaw) {
			if (!/^\d+$/.test(meterRaw)) return { error: "متر نامعتبر است" };
			meter = Number(meterRaw);
		} else {
			meter = 0;
		}
	}

	if (!Number.isFinite(kilometer) || kilometer < 0) {
		return { error: "کیلومتر نامعتبر است" };
	}
	if (!Number.isInteger(meter) || meter < 0 || meter > 999) {
		return { error: "متر باید بین ۰ تا ۹۹۹ باشد" };
	}
	return { kilometer, meter };
}

export function dateTimeInputValue(value?: string): string {
	if (!value) return "";
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return "";
	const pad = (number: number) => String(number).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${
		pad(date.getDate())
	}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function isoFromDateTimeInput(value: string): string | undefined {
	const text = (value ?? "").trim();
	if (!text) return undefined;
	const date = new Date(text);
	if (Number.isNaN(date.getTime())) return undefined;
	return date.toISOString();
}

export const LOCATION_SCOPE_KEYS = [
	"location",
	"travel_direction",
	"laneId",
] as const;

const LOCATION_SCOPE_KEY_SET = new Set<string>(LOCATION_SCOPE_KEYS);

export function locationScopePatch(
	source: ReportSource,
	baseline: ReportDetailDoc,
	draft: ReportDetailDoc,
): ReviewPatch {
	const patch = buildReviewPatch(source, baseline, draft);
	const scoped: ReviewPatch = {};
	for (const [key, value] of Object.entries(patch)) {
		if (LOCATION_SCOPE_KEY_SET.has(key)) scoped[key] = value;
	}
	return scoped;
}

export function locationScopeDirty(
	source: ReportSource,
	baseline: ReportDetailDoc,
	draft: ReportDetailDoc,
): boolean {
	return Object.keys(locationScopePatch(source, baseline, draft)).length > 0;
}

export function restoreLocationScope(
	source: ReportSource,
	baseline: ReportDetailDoc,
	draft: ReportDetailDoc,
): ReportDetailDoc {
	const restored = cloneReportForDraft(draft);
	const draftDoc = restored as Record<string, unknown>;
	const baselineDoc = baseline as Record<string, unknown>;
	const keys =
		source === "accident"
			? ["location", "travel_direction", "lane"]
			: ["location", "travel_direction"];
	for (const key of keys) {
		if (Object.prototype.hasOwnProperty.call(baselineDoc, key)) {
			draftDoc[key] = cloneValue(baselineDoc[key]);
		} else {
			delete draftDoc[key];
		}
	}
	return restored;
}

const CANONICAL_DIRECTIONS = [
	"اهواز به بندر امام",
	"بندر امام به اهواز",
] as const;

export function directionChoices(
	current?: string,
): Array<{ value: string; label: string }> {
	const options: Array<{ value: string; label: string }> =
		CANONICAL_DIRECTIONS.map((value) => ({
			value,
			label: value,
		}));
	const trimmed = current?.trim();
	if (
		trimmed &&
		!(CANONICAL_DIRECTIONS as readonly string[]).includes(trimmed)
	) {
		options.push({ value: trimmed, label: trimmed });
	}
	return options;
}

export function validateLocationDraft(
	_source: ReportSource,
	draft: ReportDetailDoc,
): string | null {
	if (!isPoint(draft.location)) return "مختصات مکانی نامعتبر است";
	return null;
}

export function reviewDraftError(
	source: ReportSource,
	baseline: ReportDetailDoc,
	draft: ReportDetailDoc,
): string | null {
	const patch = buildReviewPatch(source, baseline, draft);

	for (const key of ["location", "gps_coords"]) {
		if (!(key in patch) || patch[key] === null) continue;
		if (!isPoint(patch[key])) return "مختصات مکانی نامعتبر است";
	}
	if ("kilometer" in patch && patch.kilometer !== null) {
		if (!isFiniteNumber(patch.kilometer) || patch.kilometer < 0) {
			return "کیلومتر نامعتبر است";
		}
	}
	if ("meter" in patch && patch.meter !== null) {
		const meter = patch.meter;
		if (
			!isFiniteNumber(meter) || !Number.isInteger(meter) ||
			meter < 0 || meter > 999
		) {
			return "متر باید بین ۰ تا ۹۹۹ باشد";
		}
	}
	if ("gps_accuracy" in patch && patch.gps_accuracy !== null) {
		if (
			!isFiniteNumber(patch.gps_accuracy) || patch.gps_accuracy < 0
		) {
			return "دقت مکانی نامعتبر است";
		}
	}
	if (
		"office_notes" in patch && patch.office_notes !== null &&
		patch.office_notes !== undefined &&
		typeof patch.office_notes !== "string"
	) {
		return "توضیحات دفتر نامعتبر است";
	}
	if (source === "accident") {
		for (const key of ["sketch_series", "sketch_serial"]) {
			if (!(key in patch)) continue;
			const value = patch[key];
			if (value === null || value === undefined || value === "") continue;
			if (typeof value !== "string") {
				return "شماره سری و سریال کروکی باید فقط شامل ارقام باشد";
			}
			const normalized = normalizeNumberText(value.trim());
			if (!/^\d{1,30}$/.test(normalized)) {
				return "شماره سری و سریال کروکی باید فقط شامل ارقام باشد";
			}
		}
		for (const key of ["dead_count", "injured_count"]) {
			if (!(key in patch) || patch[key] === null) continue;
			const count = patch[key];
			if (
				!isFiniteNumber(count) || !Number.isInteger(count) ||
				count < 0
			) {
				return "تعداد فوتی و مجروح نمی‌تواند منفی باشد";
			}
		}
		if ("vehicle_dtos" in patch) {
			const vehicles = Array.isArray(patch.vehicle_dtos)
				? patch.vehicle_dtos as VehicleDto[]
				: [];
			for (const vehicle of vehicles) {
				const year = vehicle?.year;
				if (
					year !== undefined && year !== null &&
					(year as unknown) !== ""
				) {
					if (
						!isFiniteNumber(year) || !Number.isInteger(year) ||
						year < 1300 || year > 1500
					) {
						return "سال ساخت خودرو باید بین ۱۳۰۰ تا ۱۵۰۰ باشد";
					}
				}
				const plaqueNo = vehicle?.plaque_no;
				if (
					plaqueNo !== undefined && plaqueNo !== null &&
					(plaqueNo as unknown) !== ""
				) {
					const kind = plateKindFromPlaqueTypeName(
						vehicle?.plaque_type?.name,
					) ?? "national";
					const parts = platePartsFromTuple(kind, plaqueNo);
					const issue = validatePlateParts(kind, parts);
					if (issue) return issue;
				}
			}
		}
		if ("people_dtos" in patch) {
			const people = Array.isArray(patch.people_dtos)
				? patch.people_dtos as Array<{ age?: unknown }>
				: [];
			for (const person of people) {
				const age = person?.age;
				if (age === undefined || age === null || age === "") continue;
				if (
					!isFiniteNumber(age) || !Number.isInteger(age) ||
					age < 0 || age > 120
				) {
					return "سن افراد باید بین ۰ تا ۱۲۰ باشد";
				}
			}
		}
		if ("facility_damage_dtos" in patch) {
			const damages = Array.isArray(patch.facility_damage_dtos)
				? patch.facility_damage_dtos as Array<{ quantity?: unknown }>
				: [];
			for (const damage of damages) {
				const quantity = damage?.quantity;
				if (
					quantity === undefined || quantity === null || quantity === ""
				) {
					continue;
				}
				if (!isFiniteNumber(quantity) || quantity <= 0) {
					return "مقدار خسارت باید عددی مثبت باشد";
				}
			}
		}
	}
	return null;
}
