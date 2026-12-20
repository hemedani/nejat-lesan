/**
 * The accident report form, expressed as a form definition.
 *
 * Moved here from `mobile/src/domain/qa-accident-form.ts`, which is now a
 * re-export shim. It lives in the engine so the backend can activate this exact
 * definition as an organization's accident form — one artifact, imported by both
 * `mobile/src/domain/default-accident-form.ts` and the backend's seed.
 *
 * It began as a faithful encoding of `qa_docs/QA_AR/Accident_Report_App.html`
 * with no application code: every behaviour the prototype achieved with code is
 * expressed declaratively here. The definition now follows the Nejat freeway
 * specification and handoff (`Nejat_Freeway_App_SPEC.md`,
 * `Nejat_Developer_Handoff/`), with exact option values, labels, defaults,
 * messages, and confirmation rules:
 *
 * | Prototype/spec behaviour           | Definition mechanism                     |
 * | ---------------------------------- | ---------------------------------------- |
 * | multi-step wizard with a rail      | `pages[]`                                |
 * | pedestrian step only for four ids  | `visibleWhen` on the page                |
 * | `hasDamage = no` gate              | `visibleWhen` + `clearOnChangeWhen`      |
 * | plate type → different plate parts | `plateVariants` selected by a rule       |
 * | cargo only for five vehicle types  | `visibleWhen` + `clearOnChangeWhen`      |
 * | nested `vehicles[].passengers[]`   | nested `repeatable`                      |
 * | errors vs warnings                 | `requiredWhen` vs `validation.warnings`  |
 * | plate type clears previous plate   | `clearOnChange`                          |
 * | min one vehicle except two ids     | `minItems` + `minItemsWhen`              |
 * | confirmation before destructive UI | `confirmOnChange`                        |
 * | catalog-backed damage rows         | literal types + `catalog_components`     |
 *
 * Option values are the exact data keys (`outbound`, `property`,
 * `vehicle_pedestrian`, `hit_and_run`, …); Persian text lives only in labels.
 * The form is offline-first: every option list is literal or comes from the
 * bundled equipment catalog.
 */

import { EQUIPMENT_TYPES } from "./equipment-catalog.ts";
import type {
	ContentNode,
	FieldNode,
	FormDefinition,
	OptionItem,
	PageNode,
	RepeatableNode,
	Rule,
} from "./types.ts";

// ---------------------------------------------------------------------------
// Reusable option lists — exact spec values, labels, and order
// ---------------------------------------------------------------------------

type OptionTuple =
	| [string]
	| [string, string]
	| [string, string, OptionItem["tone"]];

const options = (items: OptionTuple[]): OptionItem[] =>
	items.map(([value, label, tone]) => ({
		value,
		label: label ?? value,
		...(tone ? { tone } : {}),
	}));

const SEVERITY = options([
	["property", "خسارتی"],
	["injury", "جرحی", "warn"],
	["fatal", "فوتی در صحنه", "danger"],
]);

const COLLISION = options([
	["vehicle_vehicle", "برخورد وسیله نقلیه با یک وسیله نقلیه"],
	["rollover", "واژگونی و سقوط"],
	["off_road", "خروج از جاده"],
	["vehicle_fixed_object", "برخورد وسیله نقلیه با شیء ثابت"],
	["fire", "ایجاد حریق", "danger"],
	["vehicle_animal", "برخورد وسیله نقلیه با حیوان"],
	["multiple", "چندبرخوردی"],
	["vehicle_multiple", "برخورد وسیله نقلیه با چند وسیله نقلیه"],
	["vehicle_parked", "برخورد با وسیله پارک‌شده"],
	["vehicle_motorcycle", "برخورد وسیله نقلیه با موتورسیکلت"],
	["vehicle_pedestrian", "برخورد وسیله نقلیه با عابر", "warn"],
	["motorcycle_bicycle", "برخورد موتورسیکلت با دوچرخه"],
	["occupant_ejected", "پرتاب سرنشین", "warn"],
	["motorcycle_motorcycle", "برخورد موتورسیکلت با موتورسیکلت"],
	["vehicle_bicycle", "برخورد وسیله نقلیه با دوچرخه", "warn"],
	["bicycle_pedestrian", "برخورد دوچرخه با عابر", "warn"],
	["motorcycle_pedestrian", "برخورد موتورسیکلت با عابر", "warn"],
	["pedestrian_fall", "سقوط عابر", "warn"],
	["rider", "برخورد با سوارکار / سوارکاران"],
	["unknown", "نامشخص"],
]);

const LIGHTING = options([
	["day", "روز"],
	["dawn", "طلوع"],
	["dusk", "غروب"],
	["lit_night", "شب با روشنایی"],
	["unlit_night", "شب بدون روشنایی"],
]);

const WEATHER = options([
	["clear", "صاف"],
	["cloudy", "ابری"],
	["rain", "بارانی"],
	["snow", "برفی"],
	["fog", "مه‌آلود"],
	["dust", "غبارآلود"],
	["wind", "باد شدید"],
	["sandstorm", "طوفان شن"],
]);

const VEHICLE_TYPE = options([
	["car", "سواری"],
	["pickup", "وانت بار"],
	["motorcycle", "موتورسیکلت"],
	["minibus", "مینی‌بوس"],
	["bus", "اتوبوس"],
	["light_truck", "کامیونت"],
	["truck", "کامیون"],
	["trailer", "تریلی"],
	["hazmat_tanker", "تانکر حمل مواد خطرناک", "danger"],
	["fire_engine", "خودروی آتش‌نشانی", "danger"],
	["other", "سایر"],
]);

const PLATE_TYPE = options([
	["national", "ملی"],
	["motorcycle", "موتورسیکلت"],
	["free_zone_permanent", "منطقه آزاد دائمی"],
	["free_zone_temporary", "منطقه آزاد موقت"],
	["temporary_special", "گذر موقت / خاص"],
	["unavailable", "فاقد پلاک / نامشخص"],
]);

const MOBILITY = options([
	["moving", "قابل حرکت"],
	["tow", "نیاز به یدک‌کش", "warn"],
	["crane", "نیاز به جرثقیل", "warn"],
]);

const CARGO = options([
	["none", "بدون بار"],
	["fuel", "مواد سوختی", "danger"],
	["farm", "محصولات کشاورزی"],
	["building", "مصالح ساختمانی"],
	["hazardous", "مواد خطرناک", "danger"],
	["other", "سایر"],
]);

const PERSON_HEALTH = options([
	["healthy", "سالم"],
	["injured", "مصدوم", "warn"],
	["fatal", "فوتی در صحنه", "danger"],
	["unknown", "نامشخص"],
]);

const DRIVER_PRESENCE = options([
	["present", "در صحنه حضور دارد"],
	["fled", "متواری شده است", "warn"],
	["fatal", "در صحنه فوت شده", "danger"],
	["hospital", "به بیمارستان منتقل شده", "warn"],
]);

const GENDER = options([
	["male", "مرد"],
	["female", "زن"],
	["unknown", "نامشخص"],
]);

const YES_NO = options([["yes", "بله"], ["no", "خیر"]]);

const DAMAGE_ACTION = options([
	["repair", "تعمیر"],
	["replace", "تعویض"],
]);

const EQUIPMENT_TYPE_OPTIONS = options(
	EQUIPMENT_TYPES.map((type): [string, string] => [
		type.equipment_type_id,
		type.label,
	]),
);

const NATIONAL_LETTERS = [
	"الف",
	"ب",
	"پ",
	"ت",
	"ث",
	"ج",
	"د",
	"ز",
	"ژ",
	"س",
	"ش",
	"ص",
	"ط",
	"ع",
	"ف",
	"ق",
	"ک",
	"گ",
	"ل",
	"م",
	"ن",
	"و",
	"ه",
	"ی",
	"D",
	"S",
];

/** The four collision types that involve a pedestrian and show the step. */
const PEDESTRIAN_COLLISIONS = [
	"vehicle_pedestrian",
	"bicycle_pedestrian",
	"motorcycle_pedestrian",
	"pedestrian_fall",
];

/** Collision types for which the form still requires at least one vehicle. */
const VEHICLE_MINIMUM_WAIVED = [
	"bicycle_pedestrian",
	"pedestrian_fall",
];

/** Collision types that expect two or more vehicles (advisory warning). */
const MULTI_VEHICLE_COLLISIONS = [
	"vehicle_vehicle",
	"multiple",
	"vehicle_multiple",
	"vehicle_parked",
	"vehicle_motorcycle",
	"motorcycle_motorcycle",
	"vehicle_bicycle",
	"motorcycle_bicycle",
];

/** Vehicle types that reveal the cargo question. */
const CARGO_VEHICLE_IDS = [
	"pickup",
	"light_truck",
	"truck",
	"trailer",
	"hazmat_tanker",
];

const NUMBERED_PLATE_TYPES = [
	"national",
	"motorcycle",
	"free_zone_permanent",
	"free_zone_temporary",
	"temporary_special",
];

const CUSTOM_COMPONENT_IDS = EQUIPMENT_TYPES.flatMap((type) =>
	type.components
		.filter((component) =>
			component.requires_custom_label || component.unit_id === null
		)
		.map((component) => component.component_id)
);

// ---------------------------------------------------------------------------
// Cross-field warning rules
// ---------------------------------------------------------------------------

const anyIn = (paths: string[], values: string[]): Rule => ({
	op: "or",
	rules: paths.map((path): Rule => ({
		op: "anyIn",
		path,
		value: values,
	})),
});

const INJURED_RULE: Rule = {
	op: "or",
	rules: [
		{
			op: "anyIn",
			path: "vehicles[].driver[].driver_presence",
			value: ["hospital"],
		},
		{
			op: "anyIn",
			path: "vehicles[].passengers[].passenger_health",
			value: ["injured"],
		},
		{
			op: "anyIn",
			path: "pedestrians[].pedestrian_health",
			value: ["injured"],
		},
	],
};

const FATAL_RULE: Rule = anyIn(
	[
		"vehicles[].driver[].driver_presence",
		"vehicles[].passengers[].passenger_health",
		"pedestrians[].pedestrian_health",
	],
	["fatal"],
);

const SEVERITY_WARNINGS: Array<{ rule: Rule; message: string }> = [
	{
		rule: {
			op: "and",
			rules: [
				{ op: "eq", path: "severity", value: "property" },
				{
					op: "or",
					rules: [INJURED_RULE, FATAL_RULE],
				},
			],
		},
		message: "شدت خسارتی است، اما برای افراد مصدومیت یا فوت ثبت شده است.",
	},
	{
		rule: {
			op: "and",
			rules: [
				{ op: "eq", path: "severity", value: "injury" },
				{ op: "not", rule: INJURED_RULE },
			],
		},
		message: "شدت جرحی است، اما مصدومی ثبت نشده است.",
	},
	{
		rule: {
			op: "and",
			rules: [
				{ op: "eq", path: "severity", value: "injury" },
				FATAL_RULE,
			],
		},
		message: "شدت جرحی است، اما فوت در صحنه ثبت شده است.",
	},
	{
		rule: {
			op: "and",
			rules: [
				{ op: "eq", path: "severity", value: "fatal" },
				{ op: "not", rule: FATAL_RULE },
			],
		},
		message: "شدت فوتی در صحنه است، اما فوتی ثبت نشده است.",
	},
];

const COLLISION_WARNINGS: Array<{ rule: Rule; message: string }> = [
	{
		rule: {
			op: "and",
			rules: [
				{
					op: "in",
					path: "collision",
					value: MULTI_VEHICLE_COLLISIONS,
				},
				{
					op: "not",
					rule: { op: "count", path: "vehicles", gte: 2 },
				},
			],
		},
		message: "برای نوع برخورد انتخاب‌شده کمتر از دو وسیله ثبت شده است.",
	},
	{
		rule: {
			op: "and",
			rules: [
				{ op: "count", path: "pedestrians", gte: 1 },
				{
					op: "nin",
					path: "collision",
					value: PEDESTRIAN_COLLISIONS,
				},
			],
		},
		message: "اطلاعات عابر پیاده با نوع برخورد انتخاب‌شده هم‌خوانی ندارد.",
	},
];

// ---------------------------------------------------------------------------
// Field helpers
// ---------------------------------------------------------------------------

let order = 0;
const nextOrder = () => ++order;

const field = (
	key: string,
	label: string,
	type: FieldNode["type"],
	extra: Partial<FieldNode> = {},
): FieldNode => ({
	kind: "field",
	key,
	type,
	label,
	order: nextOrder(),
	...extra,
});

/** Marks a field required, optionally while a rule holds. */
const must = (
	rule: Rule = { op: "always" },
	requiredMessage?: string,
): Partial<FieldNode> => ({
	requiredWhen: rule,
	...(requiredMessage ? { requiredMessage } : {}),
});

const choice = (
	key: string,
	label: string,
	items: OptionItem[],
	extra: Partial<FieldNode> = {},
): FieldNode =>
	field(key, label, "choice_group", {
		options: { kind: "literal", items },
		...extra,
	});

// ---------------------------------------------------------------------------
// Shared child groups
// ---------------------------------------------------------------------------

const personFields = (
	prefix: "passenger_" | "pedestrian_",
	statusLabel: string,
	statusMessage: string,
	attachmentsLabel: string,
): ContentNode[] => [
	choice(
		`${prefix}health`,
		statusLabel,
		PERSON_HEALTH,
		must(
			{ op: "always" },
			statusMessage,
		),
	),
	choice(`${prefix}gender`, "جنسیت", GENDER),
	field(`${prefix}attachments`, attachmentsLabel, "file"),
];

const plateField = (): FieldNode => {
	const digits = (
		key: string,
		label: string,
		length: number,
	): PlatePartInput => ({
		key,
		label,
		kind: "digits",
		length,
		inputMode: "numeric",
	});
	return field("plate", "پلاک", "plate", {
		visibleWhen: {
			op: "in",
			path: "plateType",
			value: NUMBERED_PLATE_TYPES,
		},
		...must({
			op: "in",
			path: "plateType",
			value: NUMBERED_PLATE_TYPES,
		}),
		plateVariants: [
			{
				when: { op: "eq", path: "plateType", value: "national" },
				parts: [
					digits("prefix", "دو رقم", 2),
					{
						key: "letter",
						label: "حرف",
						kind: "select",
						items: options(
							NATIONAL_LETTERS.map((
								letter,
							): [string] => [letter]),
						),
					},
					digits("serial", "سه رقم", 3),
					digits("iran", "ایران", 2),
				],
			},
			{
				when: { op: "eq", path: "plateType", value: "motorcycle" },
				parts: [
					digits("top", "سه رقم ردیف بالا", 3),
					digits("bottom", "پنج رقم ردیف پایین", 5),
				],
			},
			{
				when: {
					op: "eq",
					path: "plateType",
					value: "free_zone_permanent",
				},
				parts: [
					digits("main", "شماره اصلی پنج‌رقمی", 5),
					digits("code", "کد سمت راست دو رقمی", 2),
				],
			},
			{
				when: {
					op: "eq",
					path: "plateType",
					value: "free_zone_temporary",
				},
				parts: [
					digits("top", "شماره اصلی، پنج رقم", 5),
					digits("part1", "کد بالای سمت راست، دو رقم", 2),
					digits("bottom", "کد پایین سمت راست، چهار رقم", 4),
				],
			},
			{
				when: {
					op: "eq",
					path: "plateType",
					value: "temporary_special",
				},
				parts: [
					digits("prefix", "شماره اول، دو رقم", 2),
					digits("serial", "شماره دوم، سه رقم", 3),
					digits("top_code", "کد بالای سمت راست، دو رقم", 2),
					digits("lower_first", "بخش اول کد پایین، دو رقم", 2),
					digits(
						"lower_second",
						"بخش دوم کد پایین، یک یا دو رقم",
						2,
					),
				],
			},
		],
	});
};

type PlatePartInput = NonNullable<
	NonNullable<FieldNode["plateVariants"]>[number]["parts"][number]
>;

const vehicleFields = (): ContentNode[] => [
	choice(
		"vehicleType",
		"نوع وسیله نقلیه",
		VEHICLE_TYPE,
		{
			...must({ op: "always" }, "نوع وسیله نقلیه را مشخص کنید."),
			clearOnChangeWhen: [{
				paths: ["cargo"],
				when: {
					op: "nin",
					path: "vehicleType",
					value: CARGO_VEHICLE_IDS,
				},
			}],
		},
	),
	choice(
		"plateType",
		"نوع پلاک",
		PLATE_TYPE,
		{
			...must({ op: "always" }, "نوع پلاک را مشخص کنید."),
			clearOnChange: ["plate"],
		},
	),
	plateField(),
	choice(
		"cargo",
		"نوع بار",
		CARGO,
		{
			visibleWhen: {
				op: "in",
				path: "vehicleType",
				value: CARGO_VEHICLE_IDS,
			},
			...must(
				{
					op: "in",
					path: "vehicleType",
					value: CARGO_VEHICLE_IDS,
				},
				"نوع بار را مشخص کنید.",
			),
		},
	),
	choice(
		"mobility",
		"وضعیت جابه‌جایی پس از تصادف",
		MOBILITY,
		must(
			{ op: "always" },
			"وضعیت جابه‌جایی پس از تصادف را مشخص کنید.",
		),
	),
	field("vehicle_attachments", "مستندات وسیله", "file"),
	// The driver belongs to the vehicle, so the two are one row.
	{
		kind: "repeatable",
		key: "driver",
		label: "راننده",
		itemLabel: "راننده",
		order: nextOrder(),
		minItems: 1,
		maxItems: 1,
		children: [
			choice(
				"driver_presence",
				"وضعیت حضور راننده",
				DRIVER_PRESENCE,
				must({ op: "always" }, "وضعیت راننده را مشخص کنید."),
			),
			choice("driver_gender", "جنسیت راننده", GENDER),
			choice(
				"driver_documents",
				"آیا مدارک راننده در دسترس است؟",
				YES_NO,
				{
					confirmOnChange: {
						title: "تغییر وضعیت مدارک",
						message: "پیوست‌های مدارک راننده از پرونده حذف شوند؟",
						confirmLabel: "تأیید و حذف",
					},
					clearOnChangeWhen: [{
						paths: ["driver_document_photos"],
						when: {
							op: "eq",
							path: "driver_documents",
							value: "no",
						},
					}],
				},
			),
			field("driver_document_photos", "تصویر مدارک", "file", {
				visibleWhen: {
					op: "eq",
					path: "driver_documents",
					value: "yes",
				},
				...must(
					{
						op: "eq",
						path: "driver_documents",
						value: "yes",
					},
					"اگر مدارک در دسترس است، دست‌کم یک فایل اضافه کنید.",
				),
			}),
		],
	} as RepeatableNode,
	// Nested repeatable: passengers inside each vehicle.
	{
		kind: "repeatable",
		key: "passengers",
		label: "سرنشینان",
		order: nextOrder(),
		children: personFields(
			"passenger_",
			"وضعیت فرد",
			"وضعیت سرنشین را مشخص کنید.",
			"مستندات سرنشین",
		),
	} as RepeatableNode,
];

const damagesRepeatable = (): RepeatableNode => ({
	kind: "repeatable",
	key: "damages",
	label: "آسیب تجهیزات راه",
	itemLabel: "آسیب",
	order: nextOrder(),
	minItems: 1,
	ui: "equipment_damage",
	visibleWhen: { op: "eq", path: "hasDamage", value: "yes" },
	children: [
		choice(
			"equipmentType",
			"نوع تجهیزات راه",
			EQUIPMENT_TYPE_OPTIONS,
			{
				...must({ op: "always" }, "نوع تجهیزات راه را مشخص کنید."),
				confirmOnChange: {
					title: "تغییر نوع تجهیز",
					message:
						"با تغییر نوع، ردیف‌ها، توضیحات و مستندات همین کارت پاک می‌شوند.",
					confirmLabel: "تغییر نوع و پاک کردن",
				},
				clearOnChange: ["components", "description", "photos"],
			},
		),
		{
			kind: "repeatable",
			key: "components",
			label: "اجزای آسیب‌دیده",
			itemLabel: "جزء",
			order: nextOrder(),
			minItems: 1,
			children: [
				choice("component", "عنوان جزء", [], {
					options: {
						kind: "catalog_components",
						typePath: "equipmentType",
					},
					validation: {
						message:
							"این جزء در فهرست فعلی نیست. ردیف را پاک یا نوع تجهیز را به‌روز کنید.",
					},
					...must({ op: "always" }),
				}),
				field("quantity", "مقدار", "text", {
					validation: {
						message: "مقدار اعشاری مثبت وارد کنید.",
					},
					...must(
						{ op: "always" },
						"مقدار اعشاری مثبت وارد کنید.",
					),
				}),
				choice(
					"action",
					"اقدام موردنیاز",
					DAMAGE_ACTION,
					must(
						{ op: "always" },
						"اقدام موردنیاز را انتخاب کنید.",
					),
				),
				field("customLabel", "عنوان تجهیز یا جزء", "text", {
					visibleWhen: {
						op: "in",
						path: "component",
						value: CUSTOM_COMPONENT_IDS,
					},
					...must(
						{
							op: "in",
							path: "component",
							value: CUSTOM_COMPONENT_IDS,
						},
						"عنوان را وارد کنید.",
					),
				}),
				field("customUnit", "عنوان واحد", "text", {
					visibleWhen: {
						op: "in",
						path: "component",
						value: CUSTOM_COMPONENT_IDS,
					},
					...must(
						{
							op: "in",
							path: "component",
							value: CUSTOM_COMPONENT_IDS,
						},
						"عنوان واحد را وارد کنید.",
					),
				}),
			],
		} as RepeatableNode,
		field(
			"description",
			"توضیحات خسارت (اختیاری)",
			"textarea",
		),
		field("photos", "مستندات خسارت", "file"),
	],
});

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

const pages: PageNode[] = [
	{
		key: "location",
		title: "موقعیت",
		description: "محل دقیق واقعه و خط عبور را کنترل کنید.",
		icon: "mapPin",
		order: 1,
		sections: [{
			key: "locationSection",
			title: "موقعیت",
			order: 1,
			nodes: [
				choice(
					"direction",
					"جهت حرکت",
					options([
						["outbound", "اهواز به بندر امام"],
						["inbound", "بندر امام به اهواز"],
						["mahshahr_to_bandar_imam", "ماهشهر به بندر امام"],
						["bandar_imam_to_mahshahr", "بندر امام به ماهشهر"],
					]),
					must(
						{ op: "always" },
						"جهت حرکت را مشخص کنید.",
					),
				),
				choice(
					"lane",
					"خط / باند",
					options([
						["right_shoulder", "شانه راست"],
						["lane_1", "خط ۱"],
						["lane_2", "خط ۲"],
						["median_shoulder", "شانه چپ / میانی"],
					]),
					must({ op: "always" }, "خط / باند را مشخص کنید."),
				),
				field("incident_coords", "موقعیت روی نقشه", "location", {
					...must(
						{ op: "always" },
						"محل واقعه را روی نقشه تعیین و تأیید کنید.",
					),
				}),
			],
		}],
	},
	{
		key: "basics",
		title: "اطلاعات پایه",
		description: "زمان وقوع و موقعیت گزارش را کنترل کنید.",
		icon: "fileText",
		order: 2,
		sections: [{
			key: "basicsSection",
			title: "زمان وقوع",
			order: 1,
			nodes: [
				field("date_of_accident", "تاریخ وقوع", "date", {
					...must(
						{ op: "always" },
						"تاریخ وقوع معتبر را وارد کنید.",
					),
					binding: { kind: "pure", path: "date_of_accident" },
					defaultSource: "now",
				}),
				field("time_of_accident", "ساعت وقوع", "time", {
					...must(
						{ op: "always" },
						"ساعت وقوع معتبر را وارد کنید.",
					),
					defaultSource: "now",
				}),
				field("notes", "توضیحات (اختیاری)", "textarea"),
			],
		}],
	},
	{
		key: "accidentDetails",
		title: "مشخصات تصادف",
		description: "شدت و رخداد نهایی تصادف را مشخص کنید.",
		icon: "car",
		order: 3,
		sections: [{
			key: "accidentDetailsSection",
			title: "شدت و نوع برخورد",
			order: 1,
			nodes: [
				choice("severity", "شدت تصادف", SEVERITY, {
					...must(
						{ op: "always" },
						"شدت تصادف را مشخص کنید.",
					),
					validation: { warnings: SEVERITY_WARNINGS },
				}),
				choice("collision", "نوع برخورد", COLLISION, {
					...must(
						{ op: "always" },
						"نوع برخورد را مشخص کنید.",
					),
					confirmOnChange: {
						title: "تغییر نوع برخورد",
						message:
							"با انتخاب این نوع برخورد، اطلاعات ثبت‌شده عابران پیاده و مستنداتشان حذف و مرحله عابران غیرفعال می‌شود.",
						confirmLabel: "تغییر و حذف اطلاعات",
					},
					clearOnChangeWhen: [{
						paths: ["pedestrians"],
						when: {
							op: "nin",
							path: "collision",
							value: PEDESTRIAN_COLLISIONS,
						},
					}],
					validation: { warnings: COLLISION_WARNINGS },
				}),
			],
		}],
	},
	{
		key: "environment",
		title: "شرایط محیطی",
		description: "شرایط قابل مشاهده در زمان وقوع را ثبت کنید.",
		icon: "sun",
		order: 4,
		sections: [{
			key: "environmentSection",
			title: "روشنایی و هوا",
			order: 1,
			nodes: [
				choice(
					"lighting",
					"وضعیت روشنایی",
					LIGHTING,
					must(
						{ op: "always" },
						"وضعیت روشنایی را مشخص کنید.",
					),
				),
				choice(
					"weather",
					"وضع هوا",
					WEATHER,
					must(
						{ op: "always" },
						"وضع هوا را مشخص کنید.",
					),
				),
			],
		}],
	},
	{
		key: "vehiclesPage",
		title: "وسایل نقلیه",
		description: "اطلاعات هر وسیله درگیر را جداگانه ثبت کنید.",
		icon: "car",
		order: 5,
		sections: [{
			key: "vehiclesSection",
			title: "وسایل",
			order: 1,
			nodes: [
				{
					kind: "repeatable",
					key: "vehicles",
					label: "وسیله نقلیه",
					itemLabel: "وسیله نقلیه",
					order: nextOrder(),
					minItems: 1,
					minItemsWhen: {
						op: "nin",
						path: "collision",
						value: VEHICLE_MINIMUM_WAIVED,
					},
					children: vehicleFields(),
				} as RepeatableNode,
			],
		}],
	},
	{
		key: "people",
		title: "عابران پیاده درگیر",
		description: "اطلاعات عابران پیاده درگیر را ثبت کنید.",
		icon: "users",
		order: 6,
		visibleWhen: {
			op: "in",
			path: "collision",
			value: PEDESTRIAN_COLLISIONS,
		},
		sections: [{
			key: "peopleSection",
			title: "عابران پیاده",
			order: 1,
			nodes: [
				{
					kind: "repeatable",
					key: "pedestrians",
					label: "عابر پیاده",
					itemLabel: "عابر پیاده",
					order: nextOrder(),
					children: personFields(
						"pedestrian_",
						"وضعیت عابر",
						"وضعیت عابر پیاده را مشخص کنید.",
						"مستندات عابر پیاده",
					),
				} as RepeatableNode,
			],
		}],
	},
	{
		key: "facilityDamage",
		title: "آسیب به تجهیزات راه",
		description: "جزئیات اجزای آسیب‌دیده و اقدام موردنیاز را ثبت کنید.",
		icon: "wrench",
		order: 7,
		sections: [{
			key: "facilityDamageSection",
			title: "آسیب تجهیزات",
			order: 1,
			nodes: [
				choice(
					"hasDamage",
					"آیا به تجهیزات راه آسیب وارد شده است؟",
					YES_NO,
					{
						...must(
							{ op: "always" },
							"مشخص کنید آیا تجهیزات راه آسیب دیده‌اند.",
						),
						description:
							"در صورت انتخاب «بله»، فهرست آسیب‌ها برای ثبت جزئیات فعال می‌شود.",
						confirmOnChange: {
							title: "تغییر پاسخ آسیب تجهیزات",
							message:
								"با انتخاب «خیر»، تمام کارت‌های خسارت و مستندات آن‌ها پاک می‌شوند.",
							confirmLabel: "تأیید و پاک کردن",
						},
						clearOnChangeWhen: [{
							paths: ["damages"],
							when: {
								op: "eq",
								path: "hasDamage",
								value: "no",
							},
						}],
					},
				),
				damagesRepeatable(),
			],
		}],
	},
	{
		key: "review",
		title: "بازبینی و ثبت نهایی",
		description: "اطلاعات را کنترل و گزارش را روی این دستگاه ثبت کنید.",
		icon: "checkCircle",
		order: 8,
		ui: "review",
		sections: [{
			key: "reviewSection",
			title: "توضیحات نهایی",
			order: 1,
			nodes: [
				field("finalNotes", "توضیحات نهایی (اختیاری)", "textarea"),
				field("attachments", "مستندات مرتبط", "file"),
			],
		}],
	},
];

export const qaAccidentFormDefinition: FormDefinition = {
	schemaVersion: 1,
	name: "گزارش تصادف آزادراه اهواز ـ بندر امام",
	pages,
};
