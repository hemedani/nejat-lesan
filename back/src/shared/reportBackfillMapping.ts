export type BackfillAnswerRow = {
	step_key?: string;
	question_key?: string;
	model_name?: string;
	answer_id?: string;
	answer_ids?: string[];
	answer_name?: string;
	answer_names?: string[];
	value?: string;
};

const clean = (value: string): string =>
	value
		.replace(/ي/g, "ی")
		.replace(/ك/g, "ک")
		.replace(/\s+/g, " ")
		.trim();

export const normalizeBackfillText = (value: string): string => clean(value);

const fallbackKey = (value: string): string =>
	clean(value).replace(/\u200c/g, "");

const buildTable = (
	entries: Array<[string, string]>,
): Record<string, string> => {
	const table: Record<string, string> = {};
	for (const [label, id] of entries) {
		table[clean(label)] = id;
		table[fallbackKey(label)] = id;
	}
	return table;
};

const idsOf = (table: Record<string, string>): Set<string> =>
	new Set(Object.values(table));

export const TYPE_TABLE = buildTable([
	["فوتی", "6b099b4f63b0b6afe50a60d2"],
	["فوتی در صحنه", "6b099b4f63b0b6afe50a60d2"],
	["fatal", "6b099b4f63b0b6afe50a60d2"],
	["جرحی", "6b099b4b63b0b6afe50a6089"],
	["injury", "6b099b4b63b0b6afe50a6089"],
	["خسارتی", "6b099b4b63b0b6afe50a6080"],
	["property", "6b099b4b63b0b6afe50a6080"],
]);

export const COLLISION_TYPE_TABLE = buildTable([
	["برخورد وسیله نقلیه با وسیله نقلیه پارک شده", "6b216707e7cb7c9d58a09322"],
	["سقوط عابر", "6b09bf5763b0b6afe50c0738"],
	["ایجاد حریق", "6b09bcc863b0b6afe50be9bf"],
	["برخورد با سوارکار /سوارکاران", "6b09b75763b0b6afe50babad"],
	["برخورد با سوارکار/سوارکاران", "6b09b75763b0b6afe50babad"],
	["برخورد دوچرخه با عابر", "6b09a38763b0b6afe50ac672"],
	["برخورد موتورسیکلت با دوچرخه", "6b09a0a963b0b6afe50aa3b1"],
	["پرتاب سرنشین", "6b099be663b0b6afe50a68a2"],
	["برخورد با وسیله پارک شده", "6b099bbe63b0b6afe50a66a4"],
	["برخورد با وسیله پارک‌شده", "6b099bbe63b0b6afe50a66a4"],
	["خروج از جاده", "6b099b9663b0b6afe50a64aa"],
	["off_road", "6b099b9663b0b6afe50a64aa"],
	["برخورد وسیله نقلیه با حیوان", "6b099b8a63b0b6afe50a6413"],
	["برخورد موتورسیکلت با موتورسیکلت", "6b099b7763b0b6afe50a6322"],
	["نامشخص", "6b099b7163b0b6afe50a62c4"],
	["چند برخوردی", "6b099b5263b0b6afe50a6118"],
	["چندبرخوردی", "6b099b5263b0b6afe50a6118"],
	["واژگونی و سقوط", "6b099b5263b0b6afe50a60fd"],
	["rollover", "6b099b5263b0b6afe50a60fd"],
	["بر خورد موتورسیکلت با عابر", "6b099b4f63b0b6afe50a60d3"],
	["برخورد موتورسیکلت با عابر", "6b099b4f63b0b6afe50a60d3"],
	["برخورد وسیله نقلیه با چند وسیله نقلیه", "6b099b4f63b0b6afe50a60cd"],
	["برخورد وسیله نقلیه با عابر", "6b099b4f63b0b6afe50a60c0"],
	["برخورد با عابر پیاده", "6b099b4f63b0b6afe50a60c0"],
	["vehicle_pedestrian", "6b099b4f63b0b6afe50a60c0"],
	["برخورد وسیله نقلیه با شی ثابت", "6b099b4d63b0b6afe50a60b0"],
	["برخورد با شیء ثابت", "6b099b4d63b0b6afe50a60b0"],
	["vehicle_fixed_object", "6b099b4d63b0b6afe50a60b0"],
	["برخورد وسیله نقلیه با موتورسیکلت", "6b099b4c63b0b6afe50a6096"],
	["برخورد با موتورسیکلت", "6b099b4c63b0b6afe50a6096"],
	["برخورد وسیله نقلیه با دوچرخه", "6b099b4b63b0b6afe50a6088"],
	["برخورد وسیله نقلیه با یک وسیله نقلیه", "6b099b4b63b0b6afe50a6082"],
	["برخورد با وسیله نقلیه", "6b099b4b63b0b6afe50a6082"],
	["vehicle_vehicle", "6b099b4b63b0b6afe50a6082"],
]);

export const LIGHT_STATUS_TABLE = buildTable([
	["شب", "6b099f2763b0b6afe50a90f9"],
	["نامشخص", "6b099b7163b0b6afe50a62c3"],
	["غروب", "6b099b5263b0b6afe50a60f6"],
	["طلوع", "6b099b4f63b0b6afe50a60cc"],
	["شب با نور ناکافی", "6b099b4e63b0b6afe50a60b7"],
	["شب با نور کافی", "6b099b4b63b0b6afe50a6087"],
	["روز", "6b099b4b63b0b6afe50a6081"],
	["day", "6b099b4b63b0b6afe50a6081"],
	["شب با روشنایی", "6b099b4b63b0b6afe50a6087"],
	["lit_night", "6b099b4b63b0b6afe50a6087"],
	["شب بدون روشنایی", "6b099f2763b0b6afe50a90f9"],
	["unlit_night", "6b099f2763b0b6afe50a90f9"],
]);

export const AIR_STATUS_TABLE = buildTable([
	["تگرگ", "6b09a35163b0b6afe50ac3e7"],
	["غبار الود", "6b099d3f63b0b6afe50a795b"],
	["غبارآلود", "6b099d3f63b0b6afe50a795b"],
	["غبار آلود", "6b099d3f63b0b6afe50a795b"],
	["برفی", "6b099bb863b0b6afe50a6654"],
	["نامشخص", "6b099b7163b0b6afe50a62c6"],
	["مه الود", "6b099b6663b0b6afe50a6224"],
	["مه‌آلود", "6b099b6663b0b6afe50a6224"],
	["fog", "6b099b6663b0b6afe50a6224"],
	["طوفانی", "6b099b5963b0b6afe50a616b"],
	["طوفان شن", "6b099b5963b0b6afe50a616b"],
	["بارانی", "6b099b4f63b0b6afe50a60da"],
	["ابری", "6b099b4b63b0b6afe50a608c"],
	["cloudy", "6b099b4b63b0b6afe50a608c"],
	["صاف", "6b099b4b63b0b6afe50a6084"],
	["clear", "6b099b4b63b0b6afe50a6084"],
]);

export const POSITION_TABLE = buildTable([
	["نامشخص", "6b099b7163b0b6afe50a62c2"],
	["شانه چپ", "6ac39b9112beab6153552f33"],
	["شانه چپ / میانی", "6ac39b9112beab6153552f33"],
	["شانه چپ/میانی", "6ac39b9112beab6153552f33"],
	["شانه راست", "6ac39b9112beab6153552f32"],
	["right_shoulder", "6ac39b9112beab6153552f32"],
	["خط ۲", "6ac39b9112beab6153552f31"],
	["lane_2", "6ac39b9112beab6153552f31"],
	["خط ۱", "6ac39b9112beab6153552f30"],
	["lane_1", "6ac39b9112beab6153552f30"],
	["خط اضطراری", "6aa118b7c87359ed272fe0ca"],
	["خارج از حریم جاده", "6aa117c2c87359ed272fd091"],
	["کنار جاده (حریم جاده)", "6aa11770c87359ed272fcaf0"],
	["رفوژ میانه رو", "6aa1170ac87359ed272fc3da"],
	["شانه", "6aa116a5c87359ed272fbbef"],
	["باند سواره رو", "6aa11694c87359ed272fb9e7"],
]);

export const INCIDENT_SEVERITY_TABLE = buildTable([
	["کم", "6ac39b9112beab6153552f27"],
	["متوسط", "6ac39b9112beab6153552f28"],
	["زیاد", "6ac39b9112beab6153552f29"],
	["بحرانی", "6ac39b9112beab6153552f2a"],
]);

export const DIRECTION_TABLE = buildTable([
	["اهواز به بندر امام", "اهواز به بندر امام"],
	["outbound", "اهواز به بندر امام"],
	["بندر امام به اهواز", "بندر امام به اهواز"],
	["inbound", "بندر امام به اهواز"],
	["ماهشهر به بندر امام", "ماهشهر به بندر امام"],
	["mahshahr_to_bandar_imam", "ماهشهر به بندر امام"],
	["بندر امام به ماهشهر", "بندر امام به ماهشهر"],
	["bandar_imam_to_mahshahr", "بندر امام به ماهشهر"],
]);

const TABLE_IDS = new Map<Record<string, string>, Set<string>>();
const idsFor = (table: Record<string, string>): Set<string> => {
	let ids = TABLE_IDS.get(table);
	if (!ids) {
		ids = idsOf(table);
		TABLE_IDS.set(table, ids);
	}
	return ids;
};

export const lookupBackfillValue = (
	table: Record<string, string>,
	raw: string,
): string | null => {
	const normalized = normalizeBackfillText(raw);
	if (!normalized) return null;
	const exact = table[normalized];
	if (exact !== undefined) return exact;
	const fallback = table[fallbackKey(normalized)];
	return fallback ?? null;
};

export const latestAnswerRows = (
	rows: BackfillAnswerRow[] | undefined,
): Record<string, BackfillAnswerRow> => {
	const latest: Record<string, BackfillAnswerRow> = {};
	for (const row of rows ?? []) {
		if (!row || typeof row.question_key !== "string") continue;
		if (!row.question_key.trim()) continue;
		latest[row.question_key] = row;
	}
	return latest;
};

export type ReferenceResolution =
	| { status: "ok"; ids: string[] }
	| { status: "unmatched"; raw: string }
	| { status: "none" };

const rowCandidates = (row: BackfillAnswerRow): string[] => {
	const out: string[] = [];
	const push = (value: unknown) => {
		if (typeof value === "string" && value.trim() !== "") out.push(value);
	};
	if (Array.isArray(row.answer_ids)) {
		for (const id of row.answer_ids) push(id);
	} else push(row.answer_id);
	if (out.length > 0) return out;
	if (Array.isArray(row.answer_names)) {
		for (const name of row.answer_names) push(name);
	} else if (typeof row.answer_name === "string") {
		push(row.answer_name);
	} else if (typeof row.value === "string") {
		push(row.value);
	}
	return out;
};

export const resolveReferenceAnswer = (
	row: BackfillAnswerRow | undefined,
	table: Record<string, string>,
	multi: boolean,
): ReferenceResolution => {
	if (!row) return { status: "none" };
	const candidates = rowCandidates(row);
	if (candidates.length === 0) return { status: "none" };
	const ids = idsFor(table);
	const rawIds: string[] = [];
	if (Array.isArray(row.answer_ids)) {
		for (const id of row.answer_ids) {
			if (typeof id === "string" && id.trim() !== "") rawIds.push(id);
		}
	} else if (
		typeof row.answer_id === "string" && row.answer_id.trim() !== ""
	) {
		rawIds.push(row.answer_id);
	}
	if (rawIds.length > 0) {
		const valid = rawIds.filter((id) => ids.has(id));
		if (valid.length === rawIds.length) {
			const unique = [...new Set(valid)];
			return { status: "ok", ids: multi ? unique : [unique[0]] };
		}
	}
	const names: string[] = [];
	if (Array.isArray(row.answer_names) && row.answer_names.length > 0) {
		for (const name of row.answer_names) {
			if (typeof name === "string" && name.trim() !== "") {
				names.push(name);
			}
		}
	} else if (
		typeof row.answer_name === "string" && row.answer_name.trim() !== ""
	) {
		names.push(row.answer_name);
	} else if (typeof row.value === "string" && row.value.trim() !== "") {
		names.push(row.value);
	}
	if (names.length === 0) {
		return { status: "unmatched", raw: rawIds.join(", ") || candidates[0] };
	}
	const mapped: string[] = [];
	for (const name of names) {
		const id = lookupBackfillValue(table, name);
		if (!id) return { status: "unmatched", raw: name };
		mapped.push(id);
	}
	const unique = [...new Set(mapped)];
	return { status: "ok", ids: multi ? unique : [unique[0]] };
};

export type TextResolution =
	| { status: "ok"; text: string }
	| { status: "unmatched"; raw: string }
	| { status: "none" };

export const resolveTextAnswer = (
	row: BackfillAnswerRow | undefined,
	table: Record<string, string>,
): TextResolution => {
	if (!row) return { status: "none" };
	const raw = typeof row.answer_name === "string" && row.answer_name.trim()
		? row.answer_name
		: typeof row.value === "string" && row.value.trim()
		? row.value
		: "";
	if (!raw.trim()) return { status: "none" };
	const mapped = lookupBackfillValue(table, raw);
	if (mapped === null) return { status: "unmatched", raw: raw.trim() };
	return { status: "ok", text: mapped };
};

export const firstTextAnswer = (
	latest: Record<string, BackfillAnswerRow>,
	keys: string[],
): string | null => {
	for (const key of keys) {
		const row = latest[key];
		if (!row) continue;
		const text = typeof row.value === "string" && row.value.trim()
			? row.value
			: typeof row.answer_name === "string" && row.answer_name.trim()
			? row.answer_name
			: "";
		const trimmed = text.trim();
		if (trimmed) return trimmed;
	}
	return null;
};

export const TEHRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000;

/**
 * A stored instant as the Tehran wall-clock date (`YYYY-MM-DD`).
 *
 * Form `date` answers are calendar days in the officer's timezone, while
 * `accident.date_of_accident` is an instant. Reading the UTC date would file
 * an evening report under the previous day, so the zone is explicit.
 */
export const toTehranDateString = (value: unknown): string | undefined => {
	if (value === null || value === undefined || value === "") return undefined;
	const date = value instanceof Date
		? value
		: typeof value === "string" || typeof value === "number"
		? new Date(value)
		: null;
	if (!date || !Number.isFinite(date.getTime())) return undefined;
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: "Asia/Tehran",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(date);
	const read = (type: string) =>
		parts.find((part) => part.type === type)?.value;
	const year = read("year");
	const month = read("month");
	const day = read("day");
	return year && month && day ? `${year}-${month}-${day}` : undefined;
};

export const parseClockTime = (
	raw: unknown,
): { hours: number; minutes: number } | null => {
	if (typeof raw !== "string") return null;
	const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(raw.trim());
	if (!match) return null;
	return { hours: Number(match[1]), minutes: Number(match[2]) };
};

export const combineTehranDateTime = (
	stored: Date | string | null | undefined,
	time: unknown,
): Date | null => {
	if (!stored) return null;
	const date = stored instanceof Date ? stored : new Date(stored);
	if (!Number.isFinite(date.getTime())) return null;
	if (
		date.getUTCHours() !== 0 || date.getUTCMinutes() !== 0 ||
		date.getUTCSeconds() !== 0 || date.getUTCMilliseconds() !== 0
	) {
		return null;
	}
	const clock = parseClockTime(time);
	if (!clock) return null;
	const utcMs = Date.UTC(
		date.getUTCFullYear(),
		date.getUTCMonth(),
		date.getUTCDate(),
		clock.hours,
		clock.minutes,
	) - TEHRAN_OFFSET_MS;
	return new Date(utcMs);
};
