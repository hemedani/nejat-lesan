/**
 * Standalone road-equipment damage report, expressed as a form definition.
 *
 * One artifact shared by the backend demo seed and the mobile app: the form is
 * offline-first, so every option list is literal or comes from the bundled
 * equipment catalog. The four steps (`location`, `basics`, `damage`, `review`)
 * and their Persian copy follow chapter 7 of the Nejat freeway specification.
 *
 * | Spec behaviour                         | Definition mechanism              |
 * | -------------------------------------- | --------------------------------- |
 * | origin required, two exact origins     | literal options + `requiredWhen`  |
 * | first damage card added on entry       | `autoAddFirst`                    |
 * | equipment type drives component rows   | `catalog_components`              |
 * | active row missing fields blocks save  | `minItems` + required fields      |
 * | police-minutes attachment required     | `requiredMessage` + warning rule  |
 * | review step summary                    | `ui: "review"`                    |
 *
 * Answer keys are the exact data keys from the specification (`hit_and_run`,
 * `repair`, …); Persian text lives only in labels and messages.
 */

import { EQUIPMENT_TYPES } from "./equipment-catalog.ts";
import {
	type ContentNode,
	DEFAULT_SCHEMA_VERSION,
	type FieldNode,
	type FormDefinition,
	type OptionItem,
	type PageNode,
	type RepeatableNode,
	type Rule,
} from "./types.ts";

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

const DIRECTIONS = options([
	["outbound", "اهواز به بندر امام"],
	["inbound", "بندر امام به اهواز"],
	["mahshahr_to_bandar_imam", "ماهشهر به بندر امام"],
	["bandar_imam_to_mahshahr", "بندر امام به ماهشهر"],
]);

const LANES = options([
	["right_shoulder", "شانه راست"],
	["lane_1", "خط ۱"],
	["lane_2", "خط ۲"],
	["median_shoulder", "شانه چپ / میانی"],
]);

const ORIGINS = options([
	["hit_and_run", "برخورد و فرار"],
	["theft_vandalism", "سرقت یا تخریب"],
]);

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

const CUSTOM_COMPONENT_IDS = EQUIPMENT_TYPES.flatMap((type) =>
	type.components
		.filter((component) =>
			component.requires_custom_label || component.unit_id === null
		)
		.map((component) => component.component_id)
);

const POLICE_MINUTES_WARNING =
	"بارگذاری صورت‌جلسه کلانتری الزامی است. لطفاً ابتدا مستند مربوطه را بارگذاری کنید.";

/**
 * Positive decimal accepted from the field: ASCII/Persian/Arabic digits,
 * "." or "٫", at least one non-zero digit, no trailing decimal or grouping.
 */
const POSITIVE_DECIMAL_PATTERN =
	"^(?=.*[1-9۱-۹٠-٩])(?:[0-9۰-۹٠-٩]+(?:[.٫][0-9۰-۹٠-٩]+)?|[.٫][0-9۰-۹٠-٩]+)$";

const QUANTITY_MESSAGE = "مقدار اعشاری مثبت وارد کنید.";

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

const damageFields = (): ContentNode[] => [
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
					pattern: POSITIVE_DECIMAL_PATTERN,
					message: QUANTITY_MESSAGE,
				},
				...must({ op: "always" }, QUANTITY_MESSAGE),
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
	field("description", "توضیحات خسارت (اختیاری)", "textarea"),
	field("photos", "مستندات خسارت", "file"),
];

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
					DIRECTIONS,
					must(
						{ op: "always" },
						"جهت حرکت را مشخص کنید.",
					),
				),
				choice(
					"lane",
					"خط / باند",
					LANES,
					must({ op: "always" }, "خط / باند را مشخص کنید."),
				),
				field("location", "موقعیت روی نقشه", "location", {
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
		key: "damage",
		title: "آسیب به تجهیزات راه",
		description: "جزئیات اجزای آسیب‌دیده و اقدام موردنیاز را ثبت کنید.",
		icon: "wrench",
		order: 3,
		sections: [{
			key: "damageSection",
			title: "آسیب تجهیزات",
			order: 1,
			nodes: [
				choice(
					"origin",
					"منشأ خرابی",
					ORIGINS,
					must(
						{ op: "always" },
						"لطفاً منشأ خرابی را انتخاب کنید.",
					),
				),
				{
					kind: "repeatable",
					key: "damages",
					label: "آسیب تجهیزات راه",
					itemLabel: "آسیب",
					order: nextOrder(),
					minItems: 1,
					autoAddFirst: true,
					ui: "equipment_damage",
					children: damageFields(),
				} as RepeatableNode,
			],
		}],
	},
	{
		key: "review",
		title: "بازبینی و ثبت نهایی",
		description: "اطلاعات را کنترل و گزارش را روی این دستگاه ثبت کنید.",
		icon: "checkCircle",
		order: 4,
		ui: "review",
		sections: [{
			key: "reviewSection",
			title: "توضیحات نهایی",
			order: 1,
			nodes: [
				field("finalNotes", "توضیحات نهایی (اختیاری)", "textarea"),
				field("attachments", "مستندات مرتبط", "file", {
					...must({ op: "always" }, POLICE_MINUTES_WARNING),
					validation: {
						warnings: [{
							rule: { op: "empty", path: "attachments" },
							message: POLICE_MINUTES_WARNING,
						}],
					},
				}),
			],
		}],
	},
];

export const roadDamageFormDefinition: FormDefinition = {
	schemaVersion: DEFAULT_SCHEMA_VERSION,
	name: "گزارش خرابی تجهیزات راه",
	pages,
};
