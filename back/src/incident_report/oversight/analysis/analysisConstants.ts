export type AnalysisKey =
	| "holiday"
	| "hour"
	| "collision"
	| "severity"
	| "count"
	| "fatal"
	| "night"
	| "impact";

export const ANALYSIS_KEYS = [
	"holiday",
	"hour",
	"collision",
	"severity",
	"count",
	"fatal",
	"night",
	"impact",
] as const;

export const TEMPORAL_ANALYSES = ["count", "fatal", "night", "impact"] as const;
export const ANALYSIS_PERIODS = ["month", "year"] as const;

export const ANALYSIS_OFF_LIST = "ثبت نشده / خارج از فهرست";

export const ANALYSIS_COLLISIONS = [
	"برخورد وسیله نقلیه با یک وسیله نقلیه",
	"واژگونی و سقوط",
	"خروج از جاده",
	"برخورد وسیله نقلیه با شیء ثابت",
	"ایجاد حریق",
	"برخورد وسیله نقلیه با حیوان",
	"چندبرخوردی",
	"برخورد وسیله نقلیه با چند وسیله نقلیه",
	"برخورد با وسیله پارک‌شده",
	"برخورد وسیله نقلیه با موتورسیکلت",
	"برخورد وسیله نقلیه با عابر",
	"برخورد موتورسیکلت با دوچرخه",
	"پرتاب سرنشین",
	"برخورد موتورسیکلت با موتورسیکلت",
	"برخورد وسیله نقلیه با دوچرخه",
	"برخورد دوچرخه با عابر",
	"برخورد موتورسیکلت با عابر",
	"سقوط عابر",
	"برخورد با سوارکار / سوارکاران",
	"نامشخص",
] as const;

export const ANALYSIS_SEVERITY = ["خسارتی", "جرحی", "فوتی در صحنه"] as const;
export const ANALYSIS_SEVERE = ["جرحی", "فوتی در صحنه"] as const;

export const ANALYSIS_LIGHT = [
	"روز",
	"طلوع",
	"غروب",
	"شب با روشنایی",
	"شب بدون روشنایی",
] as const;
export const ANALYSIS_NIGHT_LIT = "شب با روشنایی";
export const ANALYSIS_NIGHT_UNLIT = "شب بدون روشنایی";

export const ANALYSIS_WEATHER = [
	"صاف",
	"ابری",
	"بارانی",
	"برفی",
	"مه‌آلود",
	"غبارآلود",
	"باد شدید",
	"طوفان شن",
] as const;

export const ANALYSIS_VEHICLE_TYPES = [
	"سواری",
	"وانت بار",
	"موتورسیکلت",
	"مینی‌بوس",
	"اتوبوس",
	"کامیونت",
	"کامیون",
	"تریلی",
	"تانکر حمل مواد خطرناک",
	"خودروی آتش‌نشانی",
	"سایر",
] as const;

export const ANALYSIS_CARGO_TYPES = [
	"بدون بار",
	"مواد سوختی",
	"محصولات کشاورزی",
	"مصالح ساختمانی",
	"مواد خطرناک",
	"سایر",
] as const;

export const CARGO_VEHICLE_TYPES = [
	"وانت بار",
	"کامیونت",
	"کامیون",
	"تریلی",
	"تانکر حمل مواد خطرناک",
] as const;

export const ANALYSIS_MONTHS = [
	"فروردین",
	"اردیبهشت",
	"خرداد",
	"تیر",
	"مرداد",
	"شهریور",
	"مهر",
	"آبان",
	"آذر",
	"دی",
	"بهمن",
	"اسفند",
] as const;

export const ANALYSIS_DAYS = [
	"شنبه",
	"یکشنبه",
	"دوشنبه",
	"سه‌شنبه",
	"چهارشنبه",
	"پنجشنبه",
	"جمعه",
] as const;

export const ANALYSIS_TITLES: Record<AnalysisKey, string> = {
	holiday: "تحلیل ماهانه تعطیلات",
	hour: "تحلیل ساعتی روز و هفته",
	collision: "تحلیل انواع برخورد",
	severity: "سهم شدت تصادف",
	count: "شمار تصادفات",
	fatal: "سهم تصادفات فوتی از شدید",
	night: "تصادف در شب",
	impact: "نحوه و نوع برخورد",
};

export const labelKey = (value: string): string =>
	(value ?? "")
		.trim()
		.replaceAll("ي", "ی")
		.replaceAll("ك", "ک")
		.replaceAll("\u200c", "")
		.replace(/\s+/g, " ")
		.trim();

type AliasEntry = readonly [alias: string, canonical: string];

type CanonicalTable = {
	values: readonly string[];
	aliases: readonly AliasEntry[];
};

type CanonicalMaps = {
	byLabel: Map<string, string>;
	filterValues: Map<string, string[]>;
};

const buildMaps = (table: CanonicalTable): CanonicalMaps => {
	const byLabel = new Map<string, string>();
	const filterValues = new Map<string, string[]>();
	const addFilterValue = (canonical: string, raw: string) => {
		const key = labelKey(canonical);
		const list = filterValues.get(key) ?? [];
		if (!list.includes(raw)) list.push(raw);
		filterValues.set(key, list);
	};
	for (const canonical of table.values) {
		byLabel.set(labelKey(canonical), canonical);
		addFilterValue(canonical, canonical);
	}
	for (const [alias, canonical] of table.aliases) {
		byLabel.set(labelKey(alias), canonical);
		addFilterValue(canonical, alias);
	}
	return { byLabel, filterValues };
};

const canonicalFn = (
	maps: CanonicalMaps,
): (raw: unknown) => string | null =>
(raw: unknown): string | null => {
	if (typeof raw !== "string") return null;
	return maps.byLabel.get(labelKey(raw)) ?? null;
};

const filterValuesFn = (
	maps: CanonicalMaps,
): (canonical: string) => string[] =>
(canonical: string): string[] => {
	if (typeof canonical !== "string") return [];
	const resolved = maps.byLabel.get(labelKey(canonical)) ?? canonical;
	const values = maps.filterValues.get(labelKey(resolved));
	return values ? [...values] : [];
};

const SEVERITY_TABLE: CanonicalTable = {
	values: ANALYSIS_SEVERITY,
	aliases: [["فوتی", "فوتی در صحنه"]],
};

const LIGHTING_TABLE: CanonicalTable = {
	values: ANALYSIS_LIGHT,
	aliases: [
		["شب با نور کافی", ANALYSIS_NIGHT_LIT],
		["شب با نور ناکافی", ANALYSIS_NIGHT_UNLIT],
	],
};

const WEATHER_TABLE: CanonicalTable = {
	values: ANALYSIS_WEATHER,
	aliases: [
		["مه الود", "مه‌آلود"],
		["غبار الود", "غبارآلود"],
	],
};

const VEHICLE_TABLE: CanonicalTable = {
	values: ANALYSIS_VEHICLE_TYPES,
	aliases: [
		["وانت", "وانت بار"],
		["کشنده", "تریلی"],
		["موتور سیکلت", "موتورسیکلت"],
	],
};

const CARGO_TABLE: CanonicalTable = {
	values: ANALYSIS_CARGO_TYPES,
	aliases: [],
};

const COLLISION_TABLE: CanonicalTable = {
	values: ANALYSIS_COLLISIONS,
	aliases: [
		["برخورد با وسیله پارک شده", "برخورد با وسیله پارک‌شده"],
		["برخورد وسیله نقلیه با شی ثابت", "برخورد وسیله نقلیه با شیء ثابت"],
		["چند برخوردی", "چندبرخوردی"],
		["بر خورد موتورسیکلت با عابر", "برخورد موتورسیکلت با عابر"],
		[
			"برخورد وسیله نقلیه با وسیله نقلیه پارک شده",
			"برخورد با وسیله پارک‌شده",
		],
		["برخورد با سوارکار /سوارکاران", "برخورد با سوارکار / سوارکاران"],
	],
};

const SEVERITY_MAPS = buildMaps(SEVERITY_TABLE);
const LIGHTING_MAPS = buildMaps(LIGHTING_TABLE);
const WEATHER_MAPS = buildMaps(WEATHER_TABLE);
const VEHICLE_MAPS = buildMaps(VEHICLE_TABLE);
const CARGO_MAPS = buildMaps(CARGO_TABLE);
const COLLISION_MAPS = buildMaps(COLLISION_TABLE);

export const canonicalSeverity = canonicalFn(SEVERITY_MAPS);
export const canonicalLighting = canonicalFn(LIGHTING_MAPS);
export const canonicalWeather = canonicalFn(WEATHER_MAPS);
export const canonicalVehicle = canonicalFn(VEHICLE_MAPS);
export const canonicalCargo = canonicalFn(CARGO_MAPS);
export const canonicalCollision = canonicalFn(COLLISION_MAPS);

export const severityFilterValues = filterValuesFn(SEVERITY_MAPS);
export const lightingFilterValues = filterValuesFn(LIGHTING_MAPS);
export const weatherFilterValues = filterValuesFn(WEATHER_MAPS);
export const vehicleFilterValues = filterValuesFn(VEHICLE_MAPS);
export const cargoFilterValues = filterValuesFn(CARGO_MAPS);
export const collisionFilterValues = filterValuesFn(COLLISION_MAPS);

const TEMPORAL_SET = new Set<string>(TEMPORAL_ANALYSES);

export const isTemporalAnalysis = (key: AnalysisKey): boolean =>
	TEMPORAL_SET.has(key);
