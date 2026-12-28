import { assert, assertEquals } from "https://deno.land/std@0.208.0/testing/asserts.ts";
import { rebuildAnswers } from "../src/rebuild-answers.ts";
import { buildDynamicAnswers } from "../src/snapshot.ts";
import type {
	AnswerTree,
	ContentNode,
	FieldNode,
	FormDefinition,
} from "../src/types.ts";
import { DEFAULT_SCHEMA_VERSION } from "../src/types.ts";

const f = (partial: Partial<FieldNode> & { key: string }): FieldNode => ({
	kind: "field",
	type: "text",
	label: partial.key,
	order: 0,
	...partial,
} as FieldNode);

const def = (pages: Array<{ key: string; nodes: ContentNode[] }>): FormDefinition => ({
	schemaVersion: DEFAULT_SCHEMA_VERSION,
	name: "x",
	pages: pages.map((page, index) => ({
		key: page.key,
		title: page.key,
		order: index + 1,
		sections: [{
			key: `${page.key}s`,
			title: page.key,
			order: 1,
			nodes: page.nodes,
		}],
	})),
});

Deno.test("rebuildAnswers — values and reference ids become an answer tree", () => {
	const definition = def([{
		key: "scene",
		nodes: [
			f({ key: "notes" }),
			f({
				key: "collision",
				type: "reference",
				options: { kind: "reference", model: "collision_type" },
			}),
			f({
				key: "weather",
				type: "multi_select",
				options: { kind: "reference", model: "air_status" },
			}),
		],
	}]);
	const answers = rebuildAnswers(definition, [
		{ question_key: "notes", model_name: "dynamic", value: "بارانی" },
		{ question_key: "collision", model_name: "collision_type", answer_id: "c1" },
		{ question_key: "weather", model_name: "air_status", answer_ids: ["w1", "w2"] },
	]);
	assertEquals(answers, {
		notes: "بارانی",
		collision: "c1",
		weather: ["w1", "w2"],
	});
});

Deno.test("rebuildAnswers — nested repeatable paths are rebuilt", () => {
	const definition = def([{
		key: "vehicles",
		nodes: [{
			kind: "repeatable",
			key: "vehicles",
			label: "خودروها",
			order: 1,
			children: [
				f({ key: "vehicleType", type: "reference", options: { kind: "reference", model: "vehicle_type" } }),
				{
					kind: "repeatable",
					key: "driver",
					label: "راننده",
					order: 2,
					children: [f({ key: "driver_presence" })],
				},
			],
		}],
	}]);
	const answers = rebuildAnswers(definition, [
		{ question_key: "vehicles[0].vehicleType", model_name: "vehicle_type", answer_id: "v1" },
		{ question_key: "vehicles[0].driver[0].driver_presence", model_name: "dynamic", value: "yes" },
	]);
	assertEquals(answers, {
		vehicles: [{
			vehicleType: "v1",
			driver: [{ driver_presence: "yes" }],
		}],
	});
});

Deno.test("rebuildAnswers — file fields keep server ids and ignore name-only rows", () => {
	const definition = def([{
		key: "scene",
		nodes: [
			f({ key: "attachments", type: "file" }),
			f({ key: "photos", type: "file" }),
			f({ key: "single", type: "file" }),
			f({ key: "notes" }),
		],
	}]);
	const answers = rebuildAnswers(definition, [
		{ question_key: "attachments", model_name: "dynamic", answer_ids: ["f1", "f2"] },
		{ question_key: "photos", model_name: "dynamic", answer_names: ["asset-1", "photo.jpg"] },
		{ question_key: "single", model_name: "dynamic", answer_id: "f3" },
		{ question_key: "ghost", model_name: "dynamic", value: "x" },
	]);
	assertEquals(answers, {
		attachments: ["f1", "f2"],
		single: ["f3"],
	});
});

Deno.test("rebuildAnswers — round-trips unbound answers through buildDynamicAnswers", () => {
	const definition = def([{
		key: "scene",
		nodes: [
			f({ key: "notes" }),
			f({ key: "damage", type: "repeatable" as never }),
		],
	}]);
	const original: AnswerTree = { notes: "مهم" };
	const rows = buildDynamicAnswers(definition, original);
	assertEquals(rebuildAnswers(definition, rows), original);
	assert(rows.length > 0);
});
