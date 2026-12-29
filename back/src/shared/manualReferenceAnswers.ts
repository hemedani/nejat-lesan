import { ObjectId } from "@deps";
import { type FormDefinition, normalizeOptionLabel } from "@forms";
import * as models from "../../mod.ts";
import {
	getReferenceModel,
	supportsManualOptions,
} from "../form_definition/helpers.ts";

export type ManualReferenceChoice = {
	value: string;
	model: string;
	label: string;
};

export type ManualReferenceCreated = {
	model: string;
	label: string;
	_id: string;
};

type ReferenceModel = {
	find: (input: {
		filters: Record<string, unknown>;
		projection: Record<string, unknown>;
	}) => {
		toArray: () => Promise<Array<{ _id?: ObjectId; name?: unknown }>>;
	};
	insertOne: (input: {
		doc: Record<string, unknown>;
		relations?: Record<string, unknown>;
		projection: Record<string, unknown>;
	}) => Promise<{ _id?: ObjectId } | null>;
};

const collectManualItems = (
	options: {
		kind?: string;
		model?: unknown;
		manualItems?: unknown;
	} | undefined,
	choices: Map<string, ManualReferenceChoice>,
): void => {
	if (options?.kind !== "reference" || !Array.isArray(options.manualItems)) {
		return;
	}
	const model = typeof options.model === "string" ? options.model : "";
	for (const raw of options.manualItems) {
		if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
			continue;
		}
		const item = raw as Record<string, unknown>;
		if (typeof item.value !== "string" || typeof item.label !== "string") {
			continue;
		}
		choices.set(item.value, {
			value: item.value,
			model,
			label: item.label,
		});
	}
};

/**
 * Every authored manual option in a definition, keyed by its temporary value.
 */
export const collectManualReferenceChoices = (
	definition: FormDefinition,
): Map<string, ManualReferenceChoice> => {
	const choices = new Map<string, ManualReferenceChoice>();
	const visit = (nodes: unknown[] | undefined) => {
		if (!Array.isArray(nodes)) return;
		for (const raw of nodes) {
			if (typeof raw !== "object" || raw === null) continue;
			const node = raw as Record<string, unknown>;
			collectManualItems(
				node.options as {
					kind?: string;
					model?: unknown;
					manualItems?: unknown;
				} | undefined,
				choices,
			);
			visit(node.children as unknown[] | undefined);
		}
	};
	for (const page of definition?.pages ?? []) {
		for (const section of page.sections ?? []) visit(section.nodes);
	}
	return choices;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null &&
	!Array.isArray(value) && !(value instanceof Date) &&
	!(value instanceof ObjectId);

const collectUsedChoices = (
	value: unknown,
	choices: Map<string, ManualReferenceChoice>,
	used: Set<string>,
): void => {
	if (typeof value === "string") {
		if (choices.has(value)) used.add(value);
		return;
	}
	if (value instanceof Date) return;
	if (value instanceof ObjectId) {
		const key = value.toString();
		if (choices.has(key)) used.add(key);
		return;
	}
	if (Array.isArray(value)) {
		for (const item of value) collectUsedChoices(item, choices, used);
		return;
	}
	if (isPlainObject(value)) {
		for (const item of Object.values(value)) {
			collectUsedChoices(item, choices, used);
		}
	}
};

const rewriteValue = (
	value: unknown,
	replacements: Map<string, string>,
): unknown => {
	if (typeof value === "string") {
		return replacements.get(value) ?? value;
	}
	if (value instanceof Date) return value;
	if (value instanceof ObjectId) {
		const replacement = replacements.get(value.toString());
		return replacement ? new ObjectId(replacement) : value;
	}
	if (Array.isArray(value)) {
		return value.map((item) => rewriteValue(item, replacements));
	}
	if (isPlainObject(value)) {
		const result: Record<string, unknown> = {};
		for (const [key, item] of Object.entries(value)) {
			result[key] = rewriteValue(item, replacements);
		}
		return result;
	}
	return value;
};

/**
 * Materialize any manual reference choices used in a submission into real
 * catalog rows, and rewrite their temporary values to the real `_id`s.
 */
export const resolveManualReferences = async <T>(input: {
	definition: FormDefinition;
	payload: T;
	user: { _id: ObjectId };
}): Promise<{
	payload: T;
	replacements: Map<string, string>;
	created: ManualReferenceCreated[];
}> => {
	const { definition, payload, user } = input;
	const choices = collectManualReferenceChoices(definition);
	const used = new Set<string>();
	collectUsedChoices(payload, choices, used);
	if (used.size === 0) {
		return { payload, replacements: new Map(), created: [] };
	}

	const byModel = new Map<string, ManualReferenceChoice[]>();
	for (const [value, choice] of choices) {
		if (!used.has(value)) continue;
		const group = byModel.get(choice.model) ?? [];
		group.push(choice);
		byModel.set(choice.model, group);
	}

	const replacements = new Map<string, string>();
	const created: ManualReferenceCreated[] = [];

	for (const [model, group] of byModel) {
		if (!supportsManualOptions(model)) {
			throw new Error(
				`مدل «${model}» امکان افزودن گزینه دستی ندارد.`,
			);
		}
		const target = getReferenceModel(models, model) as unknown as
			| ReferenceModel
			| undefined;
		if (!target) {
			throw new Error(`مدل «${model}» در دسترس نیست.`);
		}

		const rows = await target.find({
			filters: {},
			projection: { _id: 1, name: 1 },
		}).toArray();
		const nameToId = new Map<string, string>();
		for (const row of rows) {
			if (!row._id) continue;
			const name = typeof row.name === "string" ? row.name : "";
			const normalized = normalizeOptionLabel(name);
			if (!nameToId.has(normalized)) {
				nameToId.set(normalized, row._id.toString());
			}
		}

		for (const choice of group) {
			const normalized = normalizeOptionLabel(choice.label);
			let realId = nameToId.get(normalized);
			if (!realId) {
				const inserted = await target.insertOne({
					doc: {
						name: choice.label,
						createdAt: new Date(),
						updatedAt: new Date(),
					},
					relations: { registrer: { _ids: user._id } },
					projection: { _id: 1 },
				});
				realId = inserted?._id ? inserted._id.toString() : "";
				if (!realId) {
					throw new Error(
						`ثبت گزینه دستی «${choice.label}» ناموفق بود.`,
					);
				}
				nameToId.set(normalized, realId);
				created.push({
					model,
					label: choice.label,
					_id: realId,
				});
			}
			replacements.set(choice.value, realId);
		}
	}

	return {
		payload: rewriteValue(payload, replacements) as T,
		replacements,
		created,
	};
};
