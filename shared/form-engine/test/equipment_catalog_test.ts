import {
	assert,
	assertEquals,
	assertStrictEquals,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import {
	EQUIPMENT_COMPONENT_COUNT,
	EQUIPMENT_TYPES,
	EQUIPMENT_UNITS,
	equipmentComponentById,
	equipmentTypeById,
	equipmentUnitById,
} from "../src/equipment-catalog.ts";

const UNIT_IDS = ["item", "branch", "set", "m", "m2", "m3", "kg", "custom"];
const UNIT_LABELS = [
	"عدد",
	"شاخه",
	"دست",
	"متر طول",
	"مترمربع",
	"مترمکعب",
	"کیلوگرم",
	"سایر",
];
const TYPE_IDS = [
	"guardrail",
	"handrail",
	"asphalt",
	"chevron",
	"road_stud",
	"bollard",
	"clearance_gantry",
	"lighting",
	"concrete_barrier",
	"camera",
	"regulatory_sign",
	"warning_sign",
	"guide_sign",
	"billboard",
	"sand_barrel",
	"other",
];

Deno.test("EQUIPMENT_UNITS — eight units in catalog order with labels", () => {
	assertEquals(EQUIPMENT_UNITS.map((unit) => unit.unit_id), UNIT_IDS);
	assertEquals(EQUIPMENT_UNITS.map((unit) => unit.label), UNIT_LABELS);
	assertEquals(
		EQUIPMENT_UNITS.map((unit) => unit.sort_order),
		[1, 2, 3, 4, 5, 6, 7, 8],
	);
});

Deno.test("EQUIPMENT_TYPES — sixteen types in catalog order", () => {
	assertEquals(
		EQUIPMENT_TYPES.map((type) => type.equipment_type_id),
		TYPE_IDS,
	);
	assertEquals(
		EQUIPMENT_TYPES.map((type) => type.sort_order),
		Array.from({ length: 16 }, (_, index) => index + 1),
	);
});

Deno.test("EQUIPMENT_TYPES — eighty-eight components with unique ids", () => {
	const components = EQUIPMENT_TYPES.flatMap((type) => type.components);
	assertEquals(components.length, 88);
	assertEquals(EQUIPMENT_COMPONENT_COUNT, 88);
	const ids = components.map((component) => component.component_id);
	assertEquals(new Set(ids).size, ids.length);
});

Deno.test("EQUIPMENT_TYPES — component units agree with custom-label rules", () => {
	const unitIds = new Set(EQUIPMENT_UNITS.map((unit) => unit.unit_id));
	for (const type of EQUIPMENT_TYPES) {
		const orders = type.components.map((component) => component.sort_order);
		assertEquals(
			orders,
			orders.map((_, index) => index + 1),
		);
		for (const component of type.components) {
			if (component.requires_custom_label) {
				assert(
					component.unit_id === null ||
						component.unit_id === "custom",
					`${component.component_id} requires a custom label with unit ${component.unit_id}`,
				);
			} else {
				assert(
					component.unit_id !== null &&
						unitIds.has(component.unit_id),
					`${component.component_id} needs a valid unit`,
				);
			}
			if (component.unit_id !== null) {
				assert(
					unitIds.has(component.unit_id),
					`${component.component_id} has unit ${component.unit_id}`,
				);
			}
		}
	}
});

Deno.test("lookup helpers return exact rows or undefined", () => {
	const guardrail = equipmentTypeById("guardrail");
	assertEquals(guardrail?.label, "گاردریل");
	assertEquals(guardrail?.components.length, 9);
	assertEquals(equipmentTypeById("unknown"), undefined);

	const beam = equipmentComponentById("guardrail.beam");
	assertStrictEquals(beam?.type, guardrail);
	assertEquals(beam?.component.label, "سپری");
	assertEquals(beam?.component.unit_id, "branch");
	assertEquals(equipmentComponentById("missing.component"), undefined);

	assertEquals(equipmentUnitById("m2")?.label, "مترمربع");
	assertEquals(equipmentUnitById("lightyear"), undefined);
});
