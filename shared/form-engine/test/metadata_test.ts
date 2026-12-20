import {
	assert,
	assertEquals,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import { applyCascades } from "../src/cascade.ts";
import { resolveOptions, visibleNodeKeys } from "../src/conditions.ts";
import { validateForm } from "../src/validate.ts";
import type {
	AnswerTree,
	ContentNode,
	FieldNode,
	FormDefinition,
	RepeatableNode,
} from "../src/types.ts";
import { DEFAULT_SCHEMA_VERSION } from "../src/types.ts";

const f = (partial: Partial<FieldNode> & { key: string }): FieldNode => ({
	kind: "field",
	type: "text",
	label: partial.key,
	order: 0,
	...partial,
} as FieldNode);

const page = (
	key: string,
	nodes: ContentNode[],
	extra: Partial<FormDefinition["pages"][number]> = {},
) => ({
	key,
	title: key,
	order: 1,
	...extra,
	sections: [{ key: `${key}Section`, title: key, order: 1, nodes }],
});

const definitionOf = (
	pages: FormDefinition["pages"],
): FormDefinition => ({
	schemaVersion: DEFAULT_SCHEMA_VERSION,
	name: "تست",
	pages,
});

const messages = (issues: Array<{ message: string }>) =>
	issues.map((issue) => issue.message);

// ---------------------------------------------------------------------------
// minItemsWhen
// ---------------------------------------------------------------------------

Deno.test("validateForm — minItemsWhen allows zero rows for the matching collision", () => {
	const definition = definitionOf([
		page("main", [
			f({ key: "collision", label: "نوع برخورد" }),
			{
				kind: "repeatable",
				key: "vehicles",
				label: "وسیله نقلیه",
				order: 2,
				minItems: 1,
				minItemsWhen: {
					op: "not",
					rule: {
						op: "eq",
						path: "collision",
						value: "bicycle_pedestrian",
					},
				},
				children: [f({ key: "type", label: "نوع" })],
			},
		]),
	]);

	assertEquals(
		validateForm(definition, {
			collision: "bicycle_pedestrian",
			vehicles: [],
		}).errors,
		[],
	);
	assertEquals(
		messages(
			validateForm(definition, {
				collision: "vehicle_vehicle",
				vehicles: [],
			}).errors,
		),
		["حداقل 1 مورد ثبت کنید."],
	);
	assertEquals(
		validateForm(definition, {
			collision: "bicycle_pedestrian",
			vehicles: [{ type: "دوچرخه" }],
		}).errors,
		[],
	);
});

Deno.test("validateForm — minItemsWhen inside a parent row uses the row scope", () => {
	const nested: RepeatableNode = {
		kind: "repeatable",
		key: "passengers",
		label: "سرنشین",
		order: 2,
		minItems: 1,
		minItemsWhen: {
			op: "not",
			rule: {
				op: "eq",
				path: "collision",
				value: "bicycle_pedestrian",
			},
		},
		children: [f({ key: "health", label: "وضعیت" })],
	};
	const definition = definitionOf([
		page("main", [
			f({ key: "collision", label: "نوع برخورد" }),
			{
				kind: "repeatable",
				key: "vehicles",
				label: "وسیله نقلیه",
				order: 1,
				children: [f({ key: "collision", label: "برخورد" }), nested],
			},
		]),
	]);

	const skipped = validateForm(definition, {
		// A root `collision` that differs must not leak into the row's rule.
		collision: "vehicle_vehicle",
		vehicles: [{ collision: "bicycle_pedestrian", passengers: [] }],
	});
	assertEquals(skipped.errors, []);

	const enforced = validateForm(definition, {
		collision: "bicycle_pedestrian",
		vehicles: [{ collision: "vehicle_vehicle", passengers: [] }],
	});
	assertEquals(messages(enforced.errors), ["حداقل 1 مورد ثبت کنید."]);
	assertEquals(enforced.errors[0].path, "vehicles[0].passengers");
});

// ---------------------------------------------------------------------------
// requiredMessage
// ---------------------------------------------------------------------------

Deno.test("validateForm — requiredMessage replaces the default missing-field message", () => {
	const definition = definitionOf([
		page("main", [
			f({
				key: "attachments",
				type: "file",
				requiredWhen: { op: "always" },
				requiredMessage: "بارگذاری مستند الزامی است.",
			}),
			f({ key: "optional" }),
		]),
	]);
	const result = validateForm(definition, {});
	assertEquals(messages(result.errors), ["بارگذاری مستند الزامی است."]);
	assertEquals(result.errors[0].path, "attachments");
});

Deno.test("validateForm — requiredMessage wins over optionalHint and optional fields stay quiet", () => {
	const definition = definitionOf([
		page("main", [
			f({
				key: "attachments",
				type: "file",
				requiredWhen: { op: "always" },
				optionalHint: "راهنما",
				requiredMessage: "پیام ضروری",
			}),
			f({
				key: "notes",
				requiredMessage: "نباید نمایش داده شود",
			}),
		]),
	]);
	assertEquals(messages(validateForm(definition, {}).errors), [
		"پیام ضروری",
	]);
});

// ---------------------------------------------------------------------------
// catalog_components options
// ---------------------------------------------------------------------------

Deno.test("resolveOptions — catalog_components resolves guardrail rows in catalog order", () => {
	const node = {
		options: {
			kind: "catalog_components" as const,
			typePath: "equipmentType",
		},
	};
	const items = resolveOptions(node, { equipmentType: "guardrail" });
	assertEquals(
		items.map((item) => item.value),
		[
			"guardrail.beam",
			"guardrail.post",
			"guardrail.block",
			"guardrail.terminal",
			"guardrail.reflector",
			"guardrail.terminal_film",
			"guardrail.base_plate",
			"guardrail.bolts",
			"guardrail.other",
		],
	);
	assertEquals(items[0].label, "سپری");
	assertEquals(items[0].unitId, "branch");
	assertEquals(items[1].unitId, "item");
	assertEquals(items[8].label, "سایر");
	assertEquals(items[8].unitId, "custom");
});

Deno.test("resolveOptions — catalog_components is empty when unset or unknown", () => {
	const node = {
		options: {
			kind: "catalog_components" as const,
			typePath: "equipmentType",
		},
	};
	assertEquals(resolveOptions(node, {}), []);
	assertEquals(resolveOptions(node, { equipmentType: "unknown_type" }), []);
});

Deno.test("resolveOptions — catalog_components reads a sibling in the current row scope", () => {
	const node = {
		options: {
			kind: "catalog_components" as const,
			typePath: "equipmentType",
		},
	};
	const items = resolveOptions(node, {}, [
		{ equipmentType: "sand_barrel" },
	]);
	assertEquals(items.map((item) => item.value), ["sand_barrel.barrel"]);
	assertEquals(items[0].unitId, "item");
});

// ---------------------------------------------------------------------------
// Additive metadata is inert for validation/visibility
// ---------------------------------------------------------------------------

Deno.test("metadata — confirmOnChange/requiredMessage/ui/autoAddFirst do not alter semantics", () => {
	const base = definitionOf([
		page("main", [
			f({ key: "collision", requiredWhen: { op: "always" } }),
			{
				kind: "repeatable",
				key: "damages",
				label: "آسیب",
				order: 2,
				minItems: 1,
				children: [f({ key: "type", label: "نوع" })],
			},
		]),
	]);
	const decorated = definitionOf([
		page(
			"main",
			[
				f({
					key: "collision",
					requiredWhen: { op: "always" },
					confirmOnChange: {
						title: "تأیید",
						message: "آیا مطمئن هستید؟",
						confirmLabel: "بله",
					},
				}),
				{
					kind: "repeatable",
					key: "damages",
					label: "آسیب",
					order: 2,
					minItems: 1,
					autoAddFirst: true,
					ui: "equipment_damage",
					children: [f({ key: "type", label: "نوع" })],
				},
				f({
					key: "hidden",
					visibleWhen: { op: "eq", path: "collision", value: "x" },
					confirmOnChange: {
						title: "تأیید",
						message: "پیام",
						confirmLabel: "بله",
					},
				}),
			],
			{ ui: "review" },
		),
	]);
	const answers: AnswerTree = { collision: "vehicle_vehicle", damages: [] };
	assertEquals(
		validateForm(decorated, answers).errors,
		validateForm(base, answers).errors,
	);
	assertEquals(
		visibleNodeKeys(decorated, answers),
		visibleNodeKeys(base, answers),
	);
});

// ---------------------------------------------------------------------------
// clearOnChangeWhen
// ---------------------------------------------------------------------------

const PEDESTRIAN_COLLISIONS = [
	"vehicle_pedestrian",
	"bicycle_pedestrian",
	"motorcycle_pedestrian",
	"pedestrian_fall",
];

const notPedestrian = {
	op: "not" as const,
	rule: {
		op: "in" as const,
		path: "collision",
		value: PEDESTRIAN_COLLISIONS,
	},
};

Deno.test("applyCascades — clearOnChangeWhen skips clearing between pedestrian collisions", () => {
	const definition = definitionOf([
		page("main", [
			f({
				key: "collision",
				clearOnChangeWhen: [{
					paths: ["pedestrians"],
					when: notPedestrian,
				}],
			}),
			f({ key: "pedestrians" }),
			f({ key: "notes" }),
		]),
	]);
	const before: AnswerTree = {
		collision: "vehicle_pedestrian",
		pedestrians: [{ health: "سالم" }],
		notes: "ثبت شود",
	};
	const kept = applyCascades(
		definition,
		before,
		"collision",
		"bicycle_pedestrian",
	);
	assertEquals(kept.collision, "bicycle_pedestrian");
	assertEquals(kept.pedestrians, [{ health: "سالم" }]);
	assertEquals(kept.notes, "ثبت شود");
});

Deno.test("applyCascades — clearOnChangeWhen clears listed paths when the rule holds", () => {
	const definition = definitionOf([
		page("main", [
			f({
				key: "collision",
				clearOnChangeWhen: [{
					paths: ["pedestrians"],
					when: notPedestrian,
				}],
			}),
			f({ key: "pedestrians" }),
			f({ key: "notes" }),
		]),
	]);
	const after = applyCascades(
		definition,
		{
			collision: "vehicle_pedestrian",
			pedestrians: [{ health: "سالم" }],
			notes: "ثبت شود",
		},
		"collision",
		"rollover",
	);
	assertEquals(after.collision, "rollover");
	assertEquals(after.pedestrians, undefined);
	assertEquals(after.notes, "ثبت شود");
});

Deno.test("applyCascades — clearOnChangeWhen is scoped to the changed row", () => {
	const definition = definitionOf([
		page("main", [{
			kind: "repeatable",
			key: "vehicles",
			label: "وسیله",
			order: 1,
			children: [
				f({
					key: "collision",
					clearOnChangeWhen: [{
						paths: ["passengers"],
						when: notPedestrian,
					}],
				}),
				f({ key: "passengers" }),
			],
		}]),
	]);
	const before: AnswerTree = {
		vehicles: [
			{ collision: "vehicle_pedestrian", passengers: ["a"] },
			{ collision: "bicycle_pedestrian", passengers: ["b"] },
		],
	};

	const kept = applyCascades(
		definition,
		before,
		"vehicles[0].collision",
		"pedestrian_fall",
	);
	assertEquals(
		(kept.vehicles as Array<Record<string, unknown>>)[0].passengers,
		["a"],
	);

	const cleared = applyCascades(
		definition,
		before,
		"vehicles[0].collision",
		"rollover",
	);
	const rows = cleared.vehicles as Array<Record<string, unknown>>;
	assertEquals(rows[0].passengers, undefined);
	assertEquals(rows[0].collision, "rollover");
	assertEquals(rows[1].passengers, ["b"]);
});

Deno.test("applyCascades — clearOnChangeWhen clears transitively via clearOnChange", () => {
	const definition = definitionOf([
		page("main", [
			f({
				key: "a",
				clearOnChangeWhen: [{
					paths: ["b"],
					when: { op: "eq", path: "a", value: "off" },
				}],
			}),
			f({ key: "b", clearOnChange: ["c"] }),
			f({ key: "c" }),
		]),
	]);
	const after = applyCascades(
		definition,
		{ a: "on", b: "1", c: "2" },
		"a",
		"off",
	);
	assertEquals(after.b, undefined);
	assertEquals(after.c, undefined);
});

Deno.test("applyCascades — clearOnChangeWhen does not clear when the value is unchanged", () => {
	const definition = definitionOf([
		page("main", [
			f({
				key: "collision",
				clearOnChangeWhen: [{
					paths: ["pedestrians"],
					when: notPedestrian,
				}],
			}),
			f({ key: "pedestrians" }),
		]),
	]);
	const after = applyCascades(
		definition,
		{ collision: "rollover", pedestrians: ["a"] },
		"collision",
		"rollover",
	);
	assert(Array.isArray(after.pedestrians));
});
