import {
	assert,
	assertEquals,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import {
	mergeReferenceOptions,
	normalizeOptionLabel,
	resolveOptions,
	validateForm,
} from "../src/index.ts";
import type { AnswerTree, FormDefinition } from "../src/index.ts";

const MODEL = "collision_type";

Deno.test("mergeReferenceOptions — model first, whitelist filters model only, normalizes duplicates", () => {
	const source = {
		kind: "reference" as const,
		model: MODEL,
		allowedIds: ["64b000000000000000000001"],
		manualItems: [
			{ value: "64b000000000000000000010", label: "نوع  برخورد" },
			{ value: "64b000000000000000000011", label: "خط  جديد" },
		],
	};
	const items = mergeReferenceOptions(source, [
		{ value: "64b000000000000000000001", label: "نوع برخورد" },
		{ value: "64b000000000000000000002", label: "حذف‌شده" },
	]);
	assertEquals(items.map((item) => item.value), [
		"64b000000000000000000001",
		"64b000000000000000000011",
	]);
	assertEquals(
		normalizeOptionLabel("نوع  برخورد"),
		normalizeOptionLabel("نوع برخورد"),
	);
	assertEquals(normalizeOptionLabel("علي"), normalizeOptionLabel("علی"));
	assertEquals(normalizeOptionLabel("AB"), normalizeOptionLabel("ab"));
});

Deno.test("mergeReferenceOptions — keeps duplicate model rows and suppresses matching/duplicate manuals", () => {
	const source = {
		kind: "reference" as const,
		model: MODEL,
		manualItems: [
			{ value: "64b000000000000000000010", label: "نوع  برخورد" },
			{ value: "64b000000000000000000011", label: "تکراری" },
			{ value: "64b000000000000000000012", label: "تکراری" },
			{ value: "64b000000000000000000013", label: "دستی یکتا" },
		],
	};
	const items = mergeReferenceOptions(source, [
		{ value: "64b000000000000000000001", label: "نوع برخورد" },
		{ value: "64b000000000000000000002", label: "نوع  برخورد" },
		{ value: "64b000000000000000000003", label: "خط جدید" },
	]);
	assertEquals(items.map((item) => item.value), [
		"64b000000000000000000001",
		"64b000000000000000000002",
		"64b000000000000000000003",
		"64b000000000000000000011",
		"64b000000000000000000013",
	]);
});

Deno.test("mergeReferenceOptions — allowedIds filtering keeps duplicate model rows", () => {
	const source = {
		kind: "reference" as const,
		model: MODEL,
		allowedIds: [
			"64b000000000000000000001",
			"64b000000000000000000002",
		],
		manualItems: [
			{ value: "64b000000000000000000010", label: "نوع برخورد" },
			{ value: "64b000000000000000000011", label: "خط جدید" },
		],
	};
	const items = mergeReferenceOptions(source, [
		{ value: "64b000000000000000000001", label: "نوع برخورد" },
		{ value: "64b000000000000000000009", label: "خارج از لیست" },
		{ value: "64b000000000000000000002", label: "نوع  برخورد" },
	]);
	assertEquals(items.map((item) => item.value), [
		"64b000000000000000000001",
		"64b000000000000000000002",
		"64b000000000000000000011",
	]);
});

Deno.test("resolveOptions — reference source falls back to manual items and applies filter", () => {
	const node = {
		options: {
			kind: "reference" as const,
			model: MODEL,
			manualItems: [
				{ value: "64b000000000000000000010", label: "دستی یک" },
				{ value: "64b000000000000000000011", label: "دستی دو" },
			],
		},
		optionsFilter: {
			mode: "static" as const,
			values: ["64b000000000000000000011"],
		},
	};
	assertEquals(resolveOptions(node, {}).map((item) => item.label), [
		"دستی دو",
	]);
});

Deno.test("validateForm — reference fields accept model ids and manual ids; literal still checks membership", () => {
	const definition: FormDefinition = {
		schemaVersion: 1,
		name: "manual-reference-test",
		pages: [{
			key: "p",
			title: "صفحه",
			order: 1,
			sections: [{
				key: "s",
				title: "بخش",
				order: 1,
				nodes: [
					{
						kind: "field",
						key: "ref",
						type: "reference",
						label: "مرجع",
						order: 1,
						options: {
							kind: "reference",
							model: MODEL,
							manualItems: [{
								value: "64b000000000000000000010",
								label: "دستی",
							}],
						},
					},
					{
						kind: "field",
						key: "lit",
						type: "select",
						label: "لیترال",
						order: 2,
						options: {
							kind: "literal",
							items: [{ value: "a", label: "الف" }],
						},
					},
				],
			}],
		}],
	};
	const ok: AnswerTree = { ref: "64b000000000000000000099" };
	assertEquals(validateForm(definition, ok).errors.length, 0);
	const manual: AnswerTree = { ref: "64b000000000000000000010" };
	assertEquals(validateForm(definition, manual).errors.length, 0);
	const bad: AnswerTree = { lit: "unknown" };
	assert(validateForm(definition, bad).errors.length > 0);
});
