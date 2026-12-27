import {
	type ContentNode,
	type FieldNode,
	type FormDefinition,
	qaAccidentFormDefinition,
} from "@forms";
import type { SeedForm } from "./forms.ts";

type NodeLike = Record<string, any>;
type Binding = NonNullable<FieldNode["binding"]>;

const REFERENCE_SOURCES: Record<
	string,
	{ model: string; binding?: Binding; type?: FieldNode["type"] }
> = {
	lane: {
		model: "position",
		binding: { kind: "relation", path: "position" },
	},
	severity: {
		model: "type",
		binding: { kind: "relation", path: "type" },
	},
	collision: {
		model: "collision_type",
		binding: { kind: "relation", path: "collision_type" },
	},
	lighting: {
		model: "light_status",
		binding: { kind: "relation", path: "light_status" },
	},
	weather: {
		model: "air_status",
		binding: { kind: "relation", path: "air_statuses", multi: true },
		type: "multi_select",
	},
	vehicleType: { model: "vehicle_type" },
	equipmentType: { model: "equipment_damage" },
};

const PURE_BINDINGS: Record<string, Binding> = {
	direction: { kind: "pure", path: "travel_direction" },
	notes: { kind: "pure", path: "officer_cause_description" },
};

const transformNodes = (nodes: NodeLike[] = []): NodeLike[] =>
	nodes.map((node) => {
		if (node.kind === "field" && typeof node.key === "string") {
			const ref = REFERENCE_SOURCES[node.key];
			if (ref) {
				node.options = { kind: "reference", model: ref.model };
				if (ref.type) node.type = ref.type;
				if (ref.binding) node.binding = ref.binding;
			}
			if (PURE_BINDINGS[node.key]) node.binding = PURE_BINDINGS[node.key];
		}
		if (Array.isArray(node.children)) {
			node.children = transformNodes(node.children);
		}
		return node;
	});

const buildAhrAccidentDefinition = (): FormDefinition => {
	const definition = JSON.parse(
		JSON.stringify(qaAccidentFormDefinition),
	) as FormDefinition;
	for (const page of definition.pages ?? []) {
		for (const section of page.sections ?? []) {
			section.nodes = transformNodes(
				section.nodes as unknown as NodeLike[],
			) as never;
		}
	}
	return definition;
};

export const ahrAccidentSeedForm = (): SeedForm => ({
	name: qaAccidentFormDefinition.name,
	description:
		"فرم کامل ثبت تصادف آزادراه با گزینه‌های برگرفته از مدل‌های داده و اتصال پاسخ‌ها به فیلدهای گزارش.",
	icon: "car",
	form_kind: "accident",
	definition: buildAhrAccidentDefinition(),
});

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
	label,
	type,
	order: nextOrder(),
	...extra,
});

const required = (): Partial<FieldNode> => ({
	requiredWhen: { op: "always" },
});

const reference = (
	key: string,
	label: string,
	model: string,
	binding: Binding,
	extra: Partial<FieldNode> = {},
): ContentNode =>
	field(
		key,
		label,
		binding.kind === "relation" && binding.multi
			? "multi_select"
			: "reference",
		{
			options: { kind: "reference", model },
			binding,
			...extra,
		},
	);

export const equipmentDamageSeedForm = (): SeedForm => {
	order = 0;
	return {
		name: "فرم خرابی تجهیزات و تاسیسات راه",
		description:
			"ثبت خرابی تجهیزات و تاسیسات راه همراه با موقعیت، نوع خرابی، شدت و اقدام انجام‌شده.",
		icon: "wrench",
		form_kind: "incident_report",
		definition: {
			schemaVersion: 1,
			name: "فرم خرابی تجهیزات و تاسیسات راه",
			pages: [
				{
					key: "location",
					title: "موقعیت و زمان",
					icon: "mapPin",
					order: 1,
					sections: [{
						key: "locationSection",
						title: "موقعیت و زمان خرابی",
						order: 1,
						nodes: [
							field("location", "موقعیت روی نقشه", "location", {
								...required(),
								binding: { kind: "pure", path: "location" },
							}),
							field(
								"occurred_at",
								"تاریخ و ساعت خرابی",
								"datetime",
								{
									...required(),
									binding: {
										kind: "pure",
										path: "occurred_at",
									},
									defaultSource: "now",
								},
							),
							field(
								"travel_direction",
								"جهت حرکت",
								"choice_group",
								{
									options: {
										kind: "literal",
										items: [
											{
												value: "outbound",
												label: "اهواز به بندر امام",
											},
											{
												value: "inbound",
												label: "بندر امام به اهواز",
											},
											{
												value:
													"mahshahr_to_bandar_imam",
												label: "ماهشهر به بندر امام",
											},
											{
												value:
													"bandar_imam_to_mahshahr",
												label: "بندر امام به ماهشهر",
											},
										],
									},
									binding: {
										kind: "pure",
										path: "travel_direction",
									},
								},
							),
						],
					}],
				},
				{
					key: "damage",
					title: "مشخصات خرابی",
					icon: "wrench",
					order: 2,
					sections: [{
						key: "damageSection",
						title: "نوع و محل خرابی",
						order: 1,
						nodes: [
							reference(
								"equipment_damages",
								"تجهیزات آسیب‌دیده",
								"equipment_damage",
								{
									kind: "relation",
									path: "equipment_damages",
									multi: true,
								},
								{ ...required() },
							),
							reference(
								"road_defects",
								"نقص‌های راه",
								"road_defect",
								{
									kind: "relation",
									path: "road_defects",
									multi: true,
								},
							),
							reference(
								"road_surface_conditions",
								"وضعیت سطح راه",
								"road_surface_condition",
								{
									kind: "relation",
									path: "road_surface_conditions",
									multi: true,
								},
							),
							reference(
								"position",
								"موقعیت در مسیر",
								"position",
								{ kind: "relation", path: "position" },
							),
							reference(
								"light_status",
								"وضعیت روشنایی",
								"light_status",
								{ kind: "relation", path: "light_status" },
							),
							reference(
								"road_situation",
								"وضعیت مسیر",
								"road_situation",
								{ kind: "relation", path: "road_situation" },
							),
							reference(
								"shoulder_status",
								"وضعیت شانه",
								"shoulder_status",
								{ kind: "relation", path: "shoulder_status" },
							),
							reference(
								"air_statuses",
								"وضع هوا",
								"air_status",
								{
									kind: "relation",
									path: "air_statuses",
									multi: true,
								},
							),
							reference(
								"incident_severity",
								"شدت خرابی",
								"incident_severity",
								{ kind: "relation", path: "incident_severity" },
							),
						],
					}],
				},
				{
					key: "report",
					title: "شرح و اقدام",
					icon: "fileText",
					order: 3,
					sections: [{
						key: "reportSection",
						title: "توضیحات گزارش",
						order: 1,
						nodes: [
							field("description", "شرح خرابی", "textarea", {
								...required(),
								binding: { kind: "pure", path: "description" },
							}),
							field(
								"is_hazard",
								"خطر فوری برای تردد دارد؟",
								"boolean",
								{
									binding: {
										kind: "pure",
										path: "is_hazard",
									},
								},
							),
							field(
								"needs_repair",
								"نیاز به تعمیر دارد؟",
								"boolean",
								{
									binding: {
										kind: "pure",
										path: "needs_repair",
									},
								},
							),
							field(
								"follow_up_required",
								"نیاز به پیگیری دارد؟",
								"boolean",
								{
									binding: {
										kind: "pure",
										path: "follow_up_required",
									},
								},
							),
							field(
								"temporary_action",
								"اقدام موقت انجام‌شده",
								"textarea",
								{
									binding: {
										kind: "pure",
										path: "temporary_action",
									},
								},
							),
							field("attachments", "مستندات مرتبط", "file"),
						],
					}],
				},
			],
		},
	};
};
