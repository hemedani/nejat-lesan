/**
 * Road-equipment catalog data, copied verbatim from the Nejat freeway spec
 * handoff (`qa_docs/app-and-patrol-dash/Nejat_Developer_Handoff/Equipment_Catalog.json`).
 *
 * Dependency-free data only: no React, no I/O, no backend imports. The shared
 * engine uses it to offer equipment types and their component rows offline, and
 * the mobile app renders the same rows with their unit labels.
 */

export type EquipmentUnitId =
	| "item"
	| "branch"
	| "set"
	| "m"
	| "m2"
	| "m3"
	| "kg"
	| "custom";

export type EquipmentUnit = {
	unit_id: EquipmentUnitId;
	label: string;
	sort_order: number;
};

export type EquipmentComponent = {
	component_id: string;
	label: string;
	unit_id: EquipmentUnitId | null;
	sort_order: number;
	requires_custom_label: boolean;
};

export type EquipmentType = {
	equipment_type_id: string;
	label: string;
	sort_order: number;
	components: EquipmentComponent[];
};

const units: EquipmentUnit[] = [
	{
		unit_id: "item",
		label: "عدد",
		sort_order: 1,
	},
	{
		unit_id: "branch",
		label: "شاخه",
		sort_order: 2,
	},
	{
		unit_id: "set",
		label: "دست",
		sort_order: 3,
	},
	{
		unit_id: "m",
		label: "متر طول",
		sort_order: 4,
	},
	{
		unit_id: "m2",
		label: "مترمربع",
		sort_order: 5,
	},
	{
		unit_id: "m3",
		label: "مترمکعب",
		sort_order: 6,
	},
	{
		unit_id: "kg",
		label: "کیلوگرم",
		sort_order: 7,
	},
	{
		unit_id: "custom",
		label: "سایر",
		sort_order: 8,
	},
];

export const EQUIPMENT_UNITS: readonly EquipmentUnit[] = Object.freeze(units);

const types: EquipmentType[] = [
	{
		equipment_type_id: "guardrail",
		label: "گاردریل",
		sort_order: 1,
		components: [
			{
				component_id: "guardrail.beam",
				label: "سپری",
				unit_id: "branch",
				sort_order: 1,
				requires_custom_label: false,
			},
			{
				component_id: "guardrail.post",
				label: "پایه گاردریل",
				unit_id: "item",
				sort_order: 2,
				requires_custom_label: false,
			},
			{
				component_id: "guardrail.block",
				label: "لقه (ضربه‌گیر)",
				unit_id: "item",
				sort_order: 3,
				requires_custom_label: false,
			},
			{
				component_id: "guardrail.terminal",
				label: "سرسپری",
				unit_id: "item",
				sort_order: 4,
				requires_custom_label: false,
			},
			{
				component_id: "guardrail.reflector",
				label: "تودلی گاردریل (شبرنگ)",
				unit_id: "item",
				sort_order: 5,
				requires_custom_label: false,
			},
			{
				component_id: "guardrail.terminal_film",
				label: "شبرنگ فسفری روی سرسپری",
				unit_id: "item",
				sort_order: 6,
				requires_custom_label: false,
			},
			{
				component_id: "guardrail.base_plate",
				label: "بیس پلیت",
				unit_id: "item",
				sort_order: 7,
				requires_custom_label: false,
			},
			{
				component_id: "guardrail.bolts",
				label: "پیچ و مهره",
				unit_id: "set",
				sort_order: 8,
				requires_custom_label: false,
			},
			{
				component_id: "guardrail.other",
				label: "سایر",
				unit_id: null,
				sort_order: 9,
				requires_custom_label: true,
			},
		],
	},
	{
		equipment_type_id: "handrail",
		label: "هندریل (حفاظ پل و آبرو)",
		sort_order: 2,
		components: [
			{
				component_id: "handrail.post",
				label: "پایه هندریل",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
			{
				component_id: "handrail.pipe",
				label: "لوله هندریل",
				unit_id: "m",
				sort_order: 2,
				requires_custom_label: false,
			},
			{
				component_id: "handrail.other",
				label: "سایر",
				unit_id: null,
				sort_order: 3,
				requires_custom_label: true,
			},
		],
	},
	{
		equipment_type_id: "asphalt",
		label: "روسازی آسفالتی",
		sort_order: 3,
		components: [
			{
				component_id: "asphalt.surface",
				label: "روسازی آسفالتی",
				unit_id: "m2",
				sort_order: 1,
				requires_custom_label: false,
			},
		],
	},
	{
		equipment_type_id: "chevron",
		label: "شورون",
		sort_order: 4,
		components: [
			{
				component_id: "chevron.post",
				label: "پایه شورون",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
			{
				component_id: "chevron.face",
				label: "صفحه تابلوی شورون",
				unit_id: "item",
				sort_order: 2,
				requires_custom_label: false,
			},
			{
				component_id: "chevron.film",
				label: "شبرنگ فلورسنت خودچسب",
				unit_id: "item",
				sort_order: 3,
				requires_custom_label: false,
			},
		],
	},
	{
		equipment_type_id: "road_stud",
		label: "چشم‌گربه‌ای",
		sort_order: 5,
		components: [
			{
				component_id: "road_stud.stud",
				label: "چشم‌گربه‌ای",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
		],
	},
	{
		equipment_type_id: "bollard",
		label: "استوانه ایمنی",
		sort_order: 6,
		components: [
			{
				component_id: "bollard.bollard",
				label: "استوانه ایمنی",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
		],
	},
	{
		equipment_type_id: "clearance_gantry",
		label: "گاباریت",
		sort_order: 7,
		components: [
			{
				component_id: "clearance_gantry.post",
				label: "پایه گاباریت",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
			{
				component_id: "clearance_gantry.beam",
				label: "تیر افقی گاباریت",
				unit_id: "item",
				sort_order: 2,
				requires_custom_label: false,
			},
			{
				component_id: "clearance_gantry.film",
				label: "شبرنگ فلورسنت خودچسب",
				unit_id: "m2",
				sort_order: 3,
				requires_custom_label: false,
			},
			{
				component_id: "clearance_gantry.base_plate",
				label: "بیس پلیت",
				unit_id: "item",
				sort_order: 4,
				requires_custom_label: false,
			},
			{
				component_id: "clearance_gantry.bolts",
				label: "پیچ و مهره",
				unit_id: "set",
				sort_order: 5,
				requires_custom_label: false,
			},
			{
				component_id: "clearance_gantry.foundation",
				label: "فونداسیون",
				unit_id: "item",
				sort_order: 6,
				requires_custom_label: false,
			},
			{
				component_id: "clearance_gantry.other",
				label: "سایر",
				unit_id: null,
				sort_order: 7,
				requires_custom_label: true,
			},
		],
	},
	{
		equipment_type_id: "lighting",
		label: "تجهیزات روشنایی",
		sort_order: 8,
		components: [
			{
				component_id: "lighting.pole",
				label: "پایه روشنایی",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
			{
				component_id: "lighting.arm",
				label: "دستک پایه روشنایی",
				unit_id: "item",
				sort_order: 2,
				requires_custom_label: false,
			},
			{
				component_id: "lighting.lamp",
				label: "چراغ روشنایی",
				unit_id: "item",
				sort_order: 3,
				requires_custom_label: false,
			},
			{
				component_id: "lighting.power_cable",
				label: "کابل برق",
				unit_id: "m",
				sort_order: 4,
				requires_custom_label: false,
			},
			{
				component_id: "lighting.fuse_box",
				label: "جعبه فیوز پایه روشنایی",
				unit_id: "item",
				sort_order: 5,
				requires_custom_label: false,
			},
			{
				component_id: "lighting.panel",
				label: "تابلو برق روشنایی",
				unit_id: "item",
				sort_order: 6,
				requires_custom_label: false,
			},
			{
				component_id: "lighting.base_plate",
				label: "بیس پلیت",
				unit_id: "item",
				sort_order: 7,
				requires_custom_label: false,
			},
			{
				component_id: "lighting.bolts",
				label: "پیچ و مهره",
				unit_id: "set",
				sort_order: 8,
				requires_custom_label: false,
			},
			{
				component_id: "lighting.foundation",
				label: "فونداسیون",
				unit_id: "item",
				sort_order: 9,
				requires_custom_label: false,
			},
			{
				component_id: "lighting.other",
				label: "سایر",
				unit_id: null,
				sort_order: 10,
				requires_custom_label: true,
			},
		],
	},
	{
		equipment_type_id: "concrete_barrier",
		label: "نیوجرسی بتنی",
		sort_order: 9,
		components: [
			{
				component_id: "concrete_barrier.section",
				label: "قطعه نیوجرسی بتنی",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
			{
				component_id: "concrete_barrier.connectors",
				label: "اتصالات نیوجرسی",
				unit_id: "item",
				sort_order: 2,
				requires_custom_label: false,
			},
			{
				component_id: "concrete_barrier.reflector",
				label: "شبرنگ نصب‌شده روی نیوجرسی",
				unit_id: "item",
				sort_order: 3,
				requires_custom_label: false,
			},
			{
				component_id: "concrete_barrier.other",
				label: "سایر",
				unit_id: null,
				sort_order: 4,
				requires_custom_label: true,
			},
		],
	},
	{
		equipment_type_id: "camera",
		label: "دوربین",
		sort_order: 10,
		components: [
			{
				component_id: "camera.surveillance",
				label: "دوربین نظارتی",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
			{
				component_id: "camera.enforcement",
				label: "دوربین ثبت تخلف",
				unit_id: "item",
				sort_order: 2,
				requires_custom_label: false,
			},
			{
				component_id: "camera.mast",
				label: "دکل دوربین",
				unit_id: "item",
				sort_order: 3,
				requires_custom_label: false,
			},
			{
				component_id: "camera.arm",
				label: "دستک دوربین",
				unit_id: "item",
				sort_order: 4,
				requires_custom_label: false,
			},
			{
				component_id: "camera.panel",
				label: "تابلو برق و تجهیزات کنترلی",
				unit_id: "item",
				sort_order: 5,
				requires_custom_label: false,
			},
			{
				component_id: "camera.power_cable",
				label: "کابل برق",
				unit_id: "m",
				sort_order: 6,
				requires_custom_label: false,
			},
			{
				component_id: "camera.fiber",
				label: "کابل فیبر نوری",
				unit_id: "m",
				sort_order: 7,
				requires_custom_label: false,
			},
			{
				component_id: "camera.network",
				label: "کابل شبکه",
				unit_id: "m",
				sort_order: 8,
				requires_custom_label: false,
			},
			{
				component_id: "camera.antenna",
				label: "آنتن ارتباطی",
				unit_id: "item",
				sort_order: 9,
				requires_custom_label: false,
			},
			{
				component_id: "camera.base_plate",
				label: "بیس پلیت",
				unit_id: "item",
				sort_order: 10,
				requires_custom_label: false,
			},
			{
				component_id: "camera.bolts",
				label: "پیچ و مهره",
				unit_id: "set",
				sort_order: 11,
				requires_custom_label: false,
			},
			{
				component_id: "camera.foundation",
				label: "فونداسیون",
				unit_id: "item",
				sort_order: 12,
				requires_custom_label: false,
			},
			{
				component_id: "camera.other",
				label: "سایر",
				unit_id: null,
				sort_order: 13,
				requires_custom_label: true,
			},
		],
	},
	{
		equipment_type_id: "regulatory_sign",
		label: "تابلوی انتظامی",
		sort_order: 11,
		components: [
			{
				component_id: "regulatory_sign.post",
				label: "پایه تابلو",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
			{
				component_id: "regulatory_sign.face",
				label: "صفحه تابلو",
				unit_id: "item",
				sort_order: 2,
				requires_custom_label: false,
			},
			{
				component_id: "regulatory_sign.film",
				label: "شبرنگ خودچسب",
				unit_id: "item",
				sort_order: 3,
				requires_custom_label: false,
			},
			{
				component_id: "regulatory_sign.base_plate",
				label: "بیس پلیت",
				unit_id: "item",
				sort_order: 4,
				requires_custom_label: false,
			},
			{
				component_id: "regulatory_sign.bolts",
				label: "پیچ و مهره",
				unit_id: "set",
				sort_order: 5,
				requires_custom_label: false,
			},
			{
				component_id: "regulatory_sign.foundation",
				label: "فونداسیون",
				unit_id: "item",
				sort_order: 6,
				requires_custom_label: false,
			},
			{
				component_id: "regulatory_sign.other",
				label: "سایر",
				unit_id: null,
				sort_order: 7,
				requires_custom_label: true,
			},
		],
	},
	{
		equipment_type_id: "warning_sign",
		label: "تابلوی اخطاری",
		sort_order: 12,
		components: [
			{
				component_id: "warning_sign.post",
				label: "پایه تابلو",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
			{
				component_id: "warning_sign.face",
				label: "صفحه تابلو",
				unit_id: "item",
				sort_order: 2,
				requires_custom_label: false,
			},
			{
				component_id: "warning_sign.film",
				label: "شبرنگ خودچسب",
				unit_id: "item",
				sort_order: 3,
				requires_custom_label: false,
			},
			{
				component_id: "warning_sign.base_plate",
				label: "بیس پلیت",
				unit_id: "item",
				sort_order: 4,
				requires_custom_label: false,
			},
			{
				component_id: "warning_sign.bolts",
				label: "پیچ و مهره",
				unit_id: "set",
				sort_order: 5,
				requires_custom_label: false,
			},
			{
				component_id: "warning_sign.foundation",
				label: "فونداسیون",
				unit_id: "item",
				sort_order: 6,
				requires_custom_label: false,
			},
			{
				component_id: "warning_sign.other",
				label: "سایر",
				unit_id: null,
				sort_order: 7,
				requires_custom_label: true,
			},
		],
	},
	{
		equipment_type_id: "guide_sign",
		label: "تابلوی اخباری",
		sort_order: 13,
		components: [
			{
				component_id: "guide_sign.post",
				label: "پایه تابلو",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
			{
				component_id: "guide_sign.face",
				label: "صفحه تابلو",
				unit_id: "m2",
				sort_order: 2,
				requires_custom_label: false,
			},
			{
				component_id: "guide_sign.film",
				label: "شبرنگ خودچسب",
				unit_id: "m2",
				sort_order: 3,
				requires_custom_label: false,
			},
			{
				component_id: "guide_sign.frame",
				label: "چارچوب و پروفیل پشت تابلو",
				unit_id: "m",
				sort_order: 4,
				requires_custom_label: false,
			},
			{
				component_id: "guide_sign.support",
				label: "سازه نگهدارنده تابلو (دروازه‌ای یا طره‌ای)",
				unit_id: "item",
				sort_order: 5,
				requires_custom_label: false,
			},
			{
				component_id: "guide_sign.base_plate",
				label: "بیس پلیت",
				unit_id: "item",
				sort_order: 6,
				requires_custom_label: false,
			},
			{
				component_id: "guide_sign.bolts",
				label: "پیچ و مهره",
				unit_id: "set",
				sort_order: 7,
				requires_custom_label: false,
			},
			{
				component_id: "guide_sign.foundation",
				label: "فونداسیون",
				unit_id: "item",
				sort_order: 8,
				requires_custom_label: false,
			},
			{
				component_id: "guide_sign.other",
				label: "سایر",
				unit_id: null,
				sort_order: 9,
				requires_custom_label: true,
			},
		],
	},
	{
		equipment_type_id: "billboard",
		label: "تابلوی تبلیغاتی",
		sort_order: 14,
		components: [
			{
				component_id: "billboard.post",
				label: "پایه تابلو",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
			{
				component_id: "billboard.face",
				label: "صفحه تابلو",
				unit_id: "m2",
				sort_order: 2,
				requires_custom_label: false,
			},
			{
				component_id: "billboard.frame",
				label: "چارچوب و پروفیل پشت تابلو",
				unit_id: "m",
				sort_order: 3,
				requires_custom_label: false,
			},
			{
				component_id: "billboard.support",
				label: "سازه نگهدارنده تابلو",
				unit_id: "item",
				sort_order: 4,
				requires_custom_label: false,
			},
			{
				component_id: "billboard.cover",
				label: "پوشش تبلیغاتی (بنر یا فلکس)",
				unit_id: "m2",
				sort_order: 5,
				requires_custom_label: false,
			},
			{
				component_id: "billboard.lamp",
				label: "چراغ روشنایی تابلو",
				unit_id: "item",
				sort_order: 6,
				requires_custom_label: false,
			},
			{
				component_id: "billboard.power_cable",
				label: "کابل برق",
				unit_id: "m",
				sort_order: 7,
				requires_custom_label: false,
			},
			{
				component_id: "billboard.base_plate",
				label: "بیس پلیت",
				unit_id: "item",
				sort_order: 8,
				requires_custom_label: false,
			},
			{
				component_id: "billboard.bolts",
				label: "پیچ و مهره",
				unit_id: "set",
				sort_order: 9,
				requires_custom_label: false,
			},
			{
				component_id: "billboard.foundation",
				label: "فونداسیون",
				unit_id: "item",
				sort_order: 10,
				requires_custom_label: false,
			},
			{
				component_id: "billboard.other",
				label: "سایر",
				unit_id: null,
				sort_order: 11,
				requires_custom_label: true,
			},
		],
	},
	{
		equipment_type_id: "sand_barrel",
		label: "بشکه ماسه‌ای",
		sort_order: 15,
		components: [
			{
				component_id: "sand_barrel.barrel",
				label: "بشکه ماسه‌ای",
				unit_id: "item",
				sort_order: 1,
				requires_custom_label: false,
			},
		],
	},
	{
		equipment_type_id: "other",
		label: "سایر",
		sort_order: 16,
		components: [
			{
				component_id: "other.other",
				label: "عنوان تجهیز یا جزء آسیب‌دیده",
				unit_id: null,
				sort_order: 1,
				requires_custom_label: true,
			},
		],
	},
];

export const EQUIPMENT_TYPES: readonly EquipmentType[] = Object.freeze(
	types,
);

export const EQUIPMENT_COMPONENT_COUNT: number = EQUIPMENT_TYPES.reduce(
	(total, type) => total + type.components.length,
	0,
);

/** Look up an equipment type by its catalog id. */
export const equipmentTypeById = (
	id: string,
): EquipmentType | undefined =>
	EQUIPMENT_TYPES.find((type) => type.equipment_type_id === id);

/** Look up a component together with the type that owns it. */
export const equipmentComponentById = (
	id: string,
): { type: EquipmentType; component: EquipmentComponent } | undefined => {
	for (const type of EQUIPMENT_TYPES) {
		const component = type.components.find((item) =>
			item.component_id === id
		);
		if (component) return { type, component };
	}
	return undefined;
};

/** Look up a measurement/unit id, including the custom unit. */
export const equipmentUnitById = (
	id: string,
): EquipmentUnit | undefined =>
	EQUIPMENT_UNITS.find((unit) => unit.unit_id === id);
