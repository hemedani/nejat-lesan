import {
	assert,
	assertEquals,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import { findNode, walkNodes } from "../src/traverse.ts";
import { validateForm } from "../src/validate.ts";
import { roadDamageFormDefinition } from "../src/road-damage-form.ts";
import { qaAccidentFormDefinition } from "../src/qa-accident-form.ts";
import { EQUIPMENT_TYPES } from "../src/equipment-catalog.ts";
import type {
	AnswerTree,
	ContentNode,
	FormDefinition,
	PageNode,
	RepeatableNode,
} from "../src/types.ts";

const POLICE_MINUTES_WARNING =
	"بارگذاری صورت‌جلسه کلانتری الزامی است. لطفاً ابتدا مستند مربوطه را بارگذاری کنید.";

const messages = (issues: Array<{ message: string }>) =>
	issues.map((issue) => issue.message);

const sectionNodes = (page: PageNode): ContentNode[] =>
	page.sections.flatMap((section) => section.nodes);

const fieldKeys = (definition: FormDefinition): string[] => {
	const keys: string[] = [];
	const collect = (nodes: ContentNode[]) => {
		for (const node of nodes) {
			keys.push(node.key);
			if (node.kind === "group" || node.kind === "repeatable") {
				collect(node.children);
			}
		}
	};
	for (const page of definition.pages) {
		collect(sectionNodes(page));
	}
	return keys;
};

const pageByKey = (key: string): PageNode => {
	const page = roadDamageFormDefinition.pages.find((entry) =>
		entry.key === key
	);
	assert(page, `page ${key} exists`);
	return page;
};

const damagePage = () => pageByKey("damage");

const damageRepeatable = (): RepeatableNode => {
	const node = sectionNodes(damagePage()).find((entry) =>
		entry.kind === "repeatable" && entry.key === "damages"
	);
	assert(node && node.kind === "repeatable", "damages repeatable exists");
	return node;
};

const componentRepeatable = (): RepeatableNode => {
	const node = damageRepeatable().children.find((entry) =>
		entry.kind === "repeatable" && entry.key === "components"
	);
	assert(node && node.kind === "repeatable", "components repeatable exists");
	return node;
};

const validAnswers = (): AnswerTree => ({
	location: {
		latitude: 31.3183,
		longitude: 48.6706,
		confirmed_at: "2026-12-18T10:00:00",
	},
	direction: "outbound",
	lane: "lane_1",
	date_of_accident: "2026-12-18",
	time_of_accident: "10:00",
	origin: "hit_and_run",
	damages: [
		{
			equipmentType: "asphalt",
			components: [
				{
					component: "asphalt.surface",
					quantity: "1.5",
					action: "repair",
				},
			],
		},
	],
	attachments: [
		{
			attachment_id: "file-1",
			name: "police-minutes.pdf",
			size: 1024,
			mime_type: "application/pdf",
		},
	],
});

const errorsFor = (answers: AnswerTree) =>
	validateForm(roadDamageFormDefinition, answers).errors;

Deno.test("road damage definition — four standalone pages in order with no accident-only fields", () => {
	assertEquals(
		roadDamageFormDefinition.pages.map((page) => page.key),
		["location", "basics", "damage", "review"],
	);
	assertEquals(roadDamageFormDefinition.name, "گزارش خرابی تجهیزات راه");
	assertEquals(pageByKey("review").ui, "review");

	const keys = new Set(fieldKeys(roadDamageFormDefinition));
	for (
		const accidentOnly of [
			"severity",
			"collision",
			"hasDamage",
			"lighting",
			"weather",
			"vehicles",
			"pedestrians",
		]
	) {
		assert(
			!keys.has(accidentOnly),
			`standalone damage form must not contain ${accidentOnly}`,
		);
	}
	for (
		const expected of [
			"location",
			"direction",
			"lane",
			"date_of_accident",
			"time_of_accident",
			"notes",
			"origin",
			"damages",
			"equipmentType",
			"components",
			"component",
			"quantity",
			"action",
			"customLabel",
			"customUnit",
			"description",
			"photos",
			"finalNotes",
			"attachments",
		]
	) {
		assert(
			keys.has(expected),
			`standalone damage form must contain ${expected}`,
		);
	}
});

Deno.test("road damage definition — origin is required with the two exact origins only", () => {
	const origin = findNode(roadDamageFormDefinition, "origin");
	assert(origin && origin.kind === "field", "origin field exists");
	assertEquals(origin.requiredWhen, { op: "always" });
	assertEquals(
		origin.options,
		{
			kind: "literal",
			items: [
				{ value: "hit_and_run", label: "برخورد و فرار" },
				{ value: "theft_vandalism", label: "سرقت یا تخریب" },
			],
		},
	);
	assertEquals(
		roadDamageFormDefinition.pages[0].key,
		"location",
		"origin lives on the damage step, not location",
	);
});

Deno.test("road damage definition — damages is auto-added, required, and rendered as equipment damage", () => {
	const damages = damageRepeatable();
	assertEquals(damages.autoAddFirst, true);
	assertEquals(damages.minItems, 1);
	assertEquals(damages.ui, "equipment_damage");
	assertEquals(componentRepeatable().minItems, 1);
});

Deno.test("road damage definition — empty answers fail origin, first card, and police-minutes attachment", () => {
	const result = validateForm(roadDamageFormDefinition, {});
	const allMessages = messages(result.errors);
	assert(
		allMessages.includes("لطفاً منشأ خرابی را انتخاب کنید."),
		`origin error missing in: ${JSON.stringify(allMessages)}`,
	);
	assert(
		allMessages.includes("حداقل 1 مورد ثبت کنید."),
		`damages minimum error missing in: ${JSON.stringify(allMessages)}`,
	);
	assert(
		allMessages.includes(POLICE_MINUTES_WARNING),
		`police-minutes message missing in: ${JSON.stringify(allMessages)}`,
	);
	assert(result.blockedPages.includes("damage"));
	assert(result.blockedPages.includes("review"));
});

Deno.test("road damage definition — complete standalone answers validate cleanly", () => {
	const answers = validAnswers();
	assertEquals(errorsFor(answers), []);
});

Deno.test("road damage definition — component options follow the row's equipment type", () => {
	const guardrail = EQUIPMENT_TYPES.find((type) =>
		type.equipment_type_id === "guardrail"
	)!;
	assertEquals(guardrail.components.length, 9);

	const answers: AnswerTree = {
		...validAnswers(),
		damages: [
			{
				equipmentType: "guardrail",
				components: [{
					component: "guardrail.beam",
					quantity: "2",
					action: "repair",
				}],
			},
		],
	};
	assertEquals(errorsFor(answers), []);

	const unknownComponent: AnswerTree = {
		...validAnswers(),
		damages: [
			{
				equipmentType: "guardrail",
				components: [{
					component: "asphalt.surface",
					quantity: "2",
					action: "repair",
				}],
			},
		],
	};
	const invalid = errorsFor(unknownComponent);
	assert(
		messages(invalid).some((message) =>
			message.includes(
				"این جزء در فهرست فعلی نیست. ردیف را پاک یا نوع تجهیز را به‌روز کنید.",
			)
		),
		`unexpected component errors: ${JSON.stringify(messages(invalid))}`,
	);
});

Deno.test("road damage definition — quantity accepts positive decimals in Persian/Arabic digits and rejects zeros, negatives and non-numbers", () => {
	const withQuantity = (quantity: unknown): AnswerTree => {
		const answers = validAnswers();
		(answers.damages as Array<Record<string, unknown>>)[0]
			.components = [{
				component: "asphalt.surface",
				quantity,
				action: "repair",
			}];
		return answers;
	};

	for (
		const accepted of [
			"0.5",
			"1",
			"001.50",
			"٫5",
			"۱۲۳٫۴۵",
			"١٢٣.٤٥",
		]
	) {
		assertEquals(
			errorsFor(withQuantity(accepted)),
			[],
			`quantity ${accepted} should pass`,
		);
	}

	for (
		const rejected of [
			"0",
			"0.00",
			"-1",
			"abc",
			"1.",
			".",
			"1,000",
			"",
		]
	) {
		const errors = errorsFor(withQuantity(rejected));
		assert(
			messages(errors).includes("مقدار اعشاری مثبت وارد کنید."),
			`quantity ${
				JSON.stringify(rejected)
			} should fail with the exact message, got ${
				JSON.stringify(messages(errors))
			}`,
		);
	}
});

Deno.test("road damage definition — incomplete active component rows and empty components block final validation", () => {
	const missingFields = validAnswers();
	(missingFields.damages as Array<Record<string, unknown>>)[0]
		.components = [{}];
	const missingMessages = messages(errorsFor(missingFields));
	assert(missingMessages.includes("اجزای آسیب‌دیده: عنوان جزء"));
	assert(missingMessages.includes("مقدار اعشاری مثبت وارد کنید."));
	assert(missingMessages.includes("اقدام موردنیاز را انتخاب کنید."));

	const customComponent = validAnswers();
	(customComponent.damages as Array<Record<string, unknown>>)[0]
		.components = [{
			component: "asphalt.surface",
		}];
	assert(
		messages(errorsFor(customComponent)).includes(
			"اقدام موردنیاز را انتخاب کنید.",
		),
	);
	const customMissing = validAnswers();
	(customMissing.damages as Array<Record<string, unknown>>)[0]
		.components = [{
			component: "guardrail.other",
			quantity: "1",
			action: "replace",
		}];
	const customMessages = messages(errorsFor(customMissing));
	assert(customMessages.includes("عنوان را وارد کنید."));
	assert(customMessages.includes("عنوان واحد را وارد کنید."));

	const noRows = validAnswers();
	(noRows.damages as Array<Record<string, unknown>>)[0].components = [];
	assert(messages(errorsFor(noRows)).includes("حداقل 1 مورد ثبت کنید."));
});

Deno.test("road damage definition — accident form stays independent and has no origin requirement", () => {
	assertEquals(findNode(qaAccidentFormDefinition, "origin"), undefined);
	const accidentResult = validateForm(qaAccidentFormDefinition, {});
	assert(
		!messages(accidentResult.errors).includes(
			"لطفاً منشأ خرابی را انتخاب کنید.",
		),
	);
	walkNodes(roadDamageFormDefinition, validAnswers(), () => {});
});
