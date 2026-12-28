import { assertEquals, assertStrictEquals } from "https://deno.land/std@0.208.0/testing/asserts.ts";
import { normalizeLiteralAnswers } from "../src/normalize-answers.ts";
import { LEGACY_ACCIDENT_OPTION_ALIASES } from "../src/legacy-answer-aliases.ts";
import type {
	AnswerTree,
	ContentNode,
	FieldNode,
	FormDefinition,
} from "../src/types.ts";
import { DEFAULT_SCHEMA_VERSION } from "../src/types.ts";

const f = (partial: Partial<FieldNode> & { key: string }): FieldNode => ({
	kind: "field",
	type: "choice_group",
	label: partial.key,
	order: 0,
	...partial,
} as FieldNode);

const def = (nodes: ContentNode[]): FormDefinition => ({
	schemaVersion: DEFAULT_SCHEMA_VERSION,
	name: "x",
	pages: [{
		key: "page",
		title: "page",
		order: 1,
		sections: [{ key: "section", title: "section", order: 1, nodes }],
	}],
});

const literal = (items: Array<[string, string]>) => ({
	kind: "literal" as const,
	items: items.map(([value, label]) => ({ value, label })),
});

Deno.test("normalizeLiteralAnswers maps Persian labels to option values", () => {
	const definition = def([
		f({
			key: "severity",
			options: literal([["property", "خسارتی"], ["injury", "جرحی"]]),
		}),
		{
			kind: "repeatable",
			key: "vehicles",
			label: "خودروها",
			order: 1,
			children: [
				f({
					key: "vehicleType",
					options: literal([["car", "سواری"], ["truck", "کامیون"]]),
				}),
			],
		},
	]);
	const answers: AnswerTree = {
		severity: "خسارتی",
		vehicles: [{ vehicleType: "سواری" }],
	};
	const normalized = normalizeLiteralAnswers(definition, answers);
	assertEquals(normalized, {
		severity: "property",
		vehicles: [{ vehicleType: "car" }],
	});
	assertEquals(answers, {
		severity: "خسارتی",
		vehicles: [{ vehicleType: "سواری" }],
	});
});

Deno.test("normalizeLiteralAnswers keeps existing values and returns same tree when unchanged", () => {
	const definition = def([
		f({
			key: "severity",
			options: literal([["property", "خسارتی"]]),
		}),
	]);
	const answers: AnswerTree = { severity: "property" };
	assertStrictEquals(normalizeLiteralAnswers(definition, answers), answers);
});

Deno.test("normalizeLiteralAnswers supports aliases and multi-select arrays", () => {
	const definition = def([
		f({
			key: "collision",
			options: literal([
				["vehicle_vehicle", "برخورد وسیله نقلیه با یک وسیله نقلیه"],
				["rollover", "واژگونی و سقوط"],
			]),
		}),
		f({
			key: "plateType",
			options: literal([
				["free_zone_permanent", "منطقه آزاد دائمی"],
				["national", "ملی"],
			]),
		}),
		f({
			key: "hazards",
			type: "multi_select",
			options: literal([["fire", "آتش‌سوزی"], ["spill", "نشت مواد"]]),
		}),
	]);
	const answers: AnswerTree = {
		collision: "برخورد با وسیله نقلیه",
		plateType: "منطقه آزاد",
		hazards: ["آتش سوزی", "spill"],
	};
	assertEquals(
		normalizeLiteralAnswers(
			definition,
			answers,
			{
				collision: {
					"برخورد با وسیله نقلیه": "vehicle_vehicle",
				},
				plateType: { "منطقه آزاد": "free_zone_permanent" },
			},
		),
		{
			collision: "vehicle_vehicle",
			plateType: "free_zone_permanent",
			hazards: ["fire", "spill"],
		},
	);
});

Deno.test("legacy accident aliases resolve label variants that changed wording", () => {
	const definition = def([
		f({
			key: "collision",
			options: literal([
				["vehicle_vehicle", "برخورد وسیله نقلیه با یک وسیله نقلیه"],
				["vehicle_fixed_object", "برخورد وسیله نقلیه با شیء ثابت"],
			]),
		}),
		{
			kind: "repeatable",
			key: "vehicles",
			label: "خودروها",
			order: 1,
			children: [
				f({
					key: "plateType",
					options: literal([
						["free_zone_permanent", "منطقه آزاد دائمی"],
						["temporary_special", "گذر موقت / خاص"],
					]),
				}),
			],
		},
	]);
	assertEquals(
		normalizeLiteralAnswers(
			definition,
			{
				collision: "برخورد با شیء ثابت",
				vehicles: [{ plateType: "منطقه آزاد" }],
			},
			LEGACY_ACCIDENT_OPTION_ALIASES,
		),
		{
			collision: "vehicle_fixed_object",
			vehicles: [{ plateType: "free_zone_permanent" }],
		},
	);
});
