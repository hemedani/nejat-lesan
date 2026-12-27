export type ReviewEditSource = "accident" | "incident_report";

const ACCIDENT_FIELD_KEYS = [
	"date_of_accident",
	"location",
	"travel_direction",
	"kilometer",
	"meter",
	"dead_count",
	"injured_count",
	"has_witness",
	"news_number",
	"police_present",
	"police_expert_name",
	"police_arrival_time",
	"officer_cause_description",
	"incident_payload",
	"vehicle_dtos",
	"pedestrian_dtos",
	"people_dtos",
	"facility_damage_dtos",
	"laneId",
	"policeStationId",
	"croquisTypeId",
	"provinceId",
	"cityId",
	"roadId",
	"trafficZoneId",
	"cityZoneId",
	"typeId",
	"positionId",
	"rulingTypeId",
	"lightStatusId",
	"collisionTypeId",
	"incidentSeverityId",
	"roadSituationId",
	"roadRepairTypeId",
	"shoulderStatusId",
	"areaUsagesIds",
	"airStatusesIds",
	"roadDefectsIds",
	"humanReasonsIds",
	"vehicleReasonsIds",
	"equipmentDamagesIds",
	"roadSurfaceConditionsIds",
] as const;

const INCIDENT_REPORT_FIELD_KEYS = [
	"occurred_at",
	"location",
	"gps_coords",
	"gps_accuracy",
	"travel_direction",
	"kilometer",
	"meter",
	"description",
	"is_hazard",
	"needs_repair",
	"follow_up_required",
	"temporary_action",
	"policeStationId",
	"provinceId",
	"cityId",
	"roadId",
	"trafficZoneId",
	"cityZoneId",
	"positionId",
	"incidentSeverityId",
	"lightStatusId",
	"roadSituationId",
	"shoulderStatusId",
	"roadDefectsIds",
	"equipmentDamagesIds",
	"airStatusesIds",
	"roadSurfaceConditionsIds",
] as const;

export const REVIEW_EDITABLE_KEYS: Record<
	ReviewEditSource,
	{ field: readonly string[]; office: readonly string[] }
> = {
	accident: {
		field: ACCIDENT_FIELD_KEYS,
		office: [
			"attachmentsIds",
			"office_notes",
			"sketch_series",
			"sketch_serial",
		],
	},
	incident_report: {
		field: INCIDENT_REPORT_FIELD_KEYS,
		office: ["attachmentsIds", "office_notes"],
	},
};

const EDITOR_LEVELS = new Set(["Manager", "Ghost", "OrgHead", "UnitHead"]);

export const isReviewEditorLevel = (level?: string): boolean =>
	!!level && EDITOR_LEVELS.has(level);

export const reviewFieldEditable = (status?: string): boolean =>
	status === "under_review";

export const reviewOfficeEditable = (status?: string): boolean =>
	status === "under_review" || status === "approved";

export const reviewFormAnswersEditable = (status?: string): boolean =>
	status === "under_review";

export const toAsciiDigits = (value: string): string =>
	value
		.replace(/[۰-۹]/g, (char) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(char)))
		.replace(/[٠-٩]/g, (char) => String("٠١٢٣٤٥٦٧٨٩".indexOf(char)));

export const REVIEW_FIELD_LOCK_MESSAGE =
	"ویرایش فیلدهای گزارش فقط در وضعیت «در حال بررسی» امکان‌پذیر است";
const FIELD_LOCK_MESSAGE = REVIEW_FIELD_LOCK_MESSAGE;
const OFFICE_LOCK_MESSAGE = "ویرایش مستندات گزارش پس از تکمیل امکان‌پذیر نیست";

/** Normalize sketch fields before storing: Persian/Arabic digits → ASCII, empty → null. */
export const normalizeReviewSketchPatch = (
	source: ReviewEditSource,
	patch: Record<string, unknown>,
): Record<string, unknown> => {
	if (source !== "accident") return patch;
	const next = { ...patch };
	for (const key of ["sketch_series", "sketch_serial"]) {
		if (!(key in next)) continue;
		const value = next[key];
		if (value === null || value === undefined || value === "") {
			next[key] = null;
			continue;
		}
		if (typeof value === "string") {
			const normalized = toAsciiDigits(value.trim());
			next[key] = normalized === "" ? null : normalized;
		}
	}
	return next;
};

export const reviewEditRefusal = (input: {
	source: ReviewEditSource;
	status?: string;
	keys: string[];
}): string | null => {
	const { source, status, keys } = input;
	if (keys.length === 0) return "هیچ تغییری برای ذخیره وجود ندارد";
	const allowed = REVIEW_EDITABLE_KEYS[source];
	const fieldKeys = new Set(allowed.field);
	const officeKeys = new Set(allowed.office);
	let touchesField = false;
	let touchesOffice = false;
	for (const key of keys) {
		if (officeKeys.has(key)) {
			touchesOffice = true;
			continue;
		}
		if (!fieldKeys.has(key)) {
			return "این فیلد در ویرایش بررسی قابل تغییر نیست";
		}
		touchesField = true;
	}
	if (touchesField && !reviewFieldEditable(status)) return FIELD_LOCK_MESSAGE;
	if (touchesOffice && !reviewOfficeEditable(status)) {
		return OFFICE_LOCK_MESSAGE;
	}
	return null;
};

const isFiniteNumber = (value: unknown): value is number =>
	typeof value === "number" && Number.isFinite(value);

const isPoint = (value: unknown): boolean => {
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

export const reviewPatchValueError = (
	source: ReviewEditSource,
	patch: Record<string, unknown>,
): string | null => {
	for (const key of ["location", "gps_coords"]) {
		if (key in patch && patch[key] !== null && patch[key] !== undefined) {
			if (!isPoint(patch[key])) return "مختصات مکانی نامعتبر است";
		}
	}
	if ("kilometer" in patch && patch.kilometer !== null) {
		if (!isFiniteNumber(patch.kilometer) || patch.kilometer < 0) {
			return "کیلومتر نامعتبر است";
		}
	}
	if ("meter" in patch && patch.meter !== null) {
		const meter = patch.meter;
		if (
			!isFiniteNumber(meter) || !Number.isInteger(meter) || meter < 0 ||
			meter > 999
		) {
			return "متر باید بین ۰ تا ۹۹۹ باشد";
		}
	}
	if ("gps_accuracy" in patch && patch.gps_accuracy !== null) {
		if (!isFiniteNumber(patch.gps_accuracy) || patch.gps_accuracy < 0) {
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
			const normalized = toAsciiDigits(value.trim());
			if (!/^\d{1,30}$/.test(normalized)) {
				return "شماره سری و سریال کروکی باید فقط شامل ارقام باشد";
			}
		}
		for (const key of ["dead_count", "injured_count"]) {
			if (!(key in patch) || patch[key] === null) continue;
			const count = patch[key];
			if (
				!isFiniteNumber(count) || !Number.isInteger(count) || count < 0
			) {
				return "تعداد فوتی و مجروح نمی‌تواند منفی باشد";
			}
		}
	}
	return null;
};
