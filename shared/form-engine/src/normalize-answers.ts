/**
 * Legacy answer normalisation.
 *
 * Older accident forms stored the Persian option label itself as the answer
 * value (`direction: "اهواز به بندر امام"`), while newer definitions use stable
 * slugs (`direction: "outbound"`) and keep the Persian text only in `label`.
 * Validation is deliberately strict about option values, so such a report could
 * render and display correctly yet fail option membership the moment a reviewer
 * tried to save it.
 *
 * This helper maps literal option labels back to the value their field declares.
 * It is opt-in and non-destructive: callers decide when to apply it (backfill,
 * review save, editor validation) and the strict validator is left untouched.
 */

import { equipmentTypeById } from "./equipment-catalog.ts";
import { parsePath, resolvePath, resolveScoped } from "./paths.ts";
import { walkNodes } from "./traverse.ts";
import type {
	AnswerTree,
	AnswerValue,
	FieldNode,
	FormDefinition,
} from "./types.ts";

export type LiteralAnswerAliases = Record<
	string,
	Record<string, string>
>;

const normaliseText = (value: string): string =>
	value
		.replace(/ي/g, "ی")
		.replace(/ك/g, "ک")
		.replace(/[\u200c\u200e\u200f\s]+/g, "");

const cloneAnswer = (value: AnswerValue): AnswerValue => {
	if (Array.isArray(value)) return value.map(cloneAnswer);
	if (typeof value === "object" && value !== null) {
		const out: Record<string, AnswerValue> = {};
		for (const [key, entry] of Object.entries(value)) {
			out[key] = cloneAnswer(entry);
		}
		return out;
	}
	return value;
};

const setAtInstancePath = (
	tree: AnswerTree,
	path: string,
	value: AnswerValue,
): void => {
	const segments = parsePath(path);
	let current: AnswerValue = tree;
	for (let index = 0; index < segments.length - 1; index++) {
		const segment = segments[index];
		if (segment.kind === "key") {
			current = (current as Record<string, AnswerValue>)[segment.name];
		} else if (segment.kind === "index") {
			current = (current as AnswerValue[])[segment.index];
		} else {
			return;
		}
		if (typeof current !== "object" || current === null) return;
	}
	const last = segments[segments.length - 1];
	if (!last) return;
	if (last.kind === "key") {
		(current as Record<string, AnswerValue>)[last.name] = value;
	} else if (last.kind === "index" && Array.isArray(current)) {
		current[last.index] = value;
	}
};

const isEmptyScalar = (value: unknown): boolean =>
	value === undefined || value === null ||
	(typeof value === "string" && value.trim() === "");

export const normalizeLiteralAnswers = (
	definition: FormDefinition,
	answers: AnswerTree,
	aliases: LiteralAnswerAliases = {},
): AnswerTree => {
	const updates: Array<{ path: string; value: AnswerValue }> = [];

	walkNodes(definition, answers, (node, meta) => {
		if (node.kind !== "field") return;
		const field = node as FieldNode;

		if (field.options?.kind === "catalog_components") {
			const typePath = field.options.typePath;
			if (typeof typePath !== "string" || typePath === "") return;
			const current = resolvePath(answers, meta.instancePath)[0];
			if (typeof current !== "string" || current === "") return;
			const typeId = resolveScoped(
				answers,
				typePath,
				meta.scope as AnswerValue[],
			).find((value): value is string =>
				typeof value === "string" && value.trim() !== ""
			);
			if (!typeId) return;
			const type = equipmentTypeById(typeId);
			if (!type) return;
			if (type.components.some((item) => item.component_id === current)) {
				return;
			}
			const raw = current;
			const normalised = normaliseText(raw);
			const byLabel = type.components.find((item) =>
				normaliseText(item.label) === normalised
			);
			if (byLabel) {
				updates.push({ path: meta.instancePath, value: byLabel.component_id });
				return;
			}
			const other = type.components.find((item) =>
				item.component_id === `${type.equipment_type_id}.other`
			);
			if (!other) return;
			updates.push({ path: meta.instancePath, value: other.component_id });
			const separator = meta.instancePath.lastIndexOf(".");
			if (separator > 0) {
				const parent = meta.instancePath.slice(0, separator);
				const labelPath = `${parent}.customLabel`;
				const unitPath = `${parent}.customUnit`;
				const labelValue = resolvePath(answers, labelPath)[0];
				if (isEmptyScalar(labelValue)) {
					updates.push({ path: labelPath, value: raw });
				}
				const unitValue = resolvePath(answers, unitPath)[0];
				if (isEmptyScalar(unitValue)) {
					updates.push({ path: unitPath, value: "عدد" });
				}
			}
			return;
		}

		if (field.options?.kind !== "literal") return;
		const items = field.options.items ?? [];
		if (items.length === 0) return;

		const byValue = new Set(items.map((item) => item.value));
		const byLabel = new Map<string, string>();
		for (const item of items) {
			const key = normaliseText(item.label);
			if (!byLabel.has(key)) byLabel.set(key, item.value);
		}
		const fieldAliases = aliases[meta.path] ?? aliases[field.key] ?? {};
		const aliasByText = new Map<string, string>();
		for (const [label, value] of Object.entries(fieldAliases)) {
			aliasByText.set(normaliseText(label), value);
		}

		const mapValue = (raw: string): string | undefined => {
			if (byValue.has(raw)) return undefined;
			const normalised = normaliseText(raw);
			const alias = aliasByText.get(normalised);
			if (alias !== undefined && byValue.has(alias) && alias !== raw) {
				return alias;
			}
			const labelValue = byLabel.get(normalised);
			if (labelValue !== undefined && labelValue !== raw) {
				return labelValue;
			}
			return undefined;
		};

		const current = resolvePath(answers, meta.instancePath)[0];
		if (typeof current === "string") {
			const next = mapValue(current);
			if (next !== undefined) {
				updates.push({ path: meta.instancePath, value: next });
			}
		} else if (Array.isArray(current)) {
			let changed = false;
			const next = current.map((entry) => {
				if (typeof entry !== "string") return entry;
				const mapped = mapValue(entry);
				if (mapped === undefined) return entry;
				changed = true;
				return mapped;
			});
			if (changed) {
				updates.push({ path: meta.instancePath, value: next });
			}
		}
	});

	if (updates.length === 0) return answers;

	const next = cloneAnswer(answers) as AnswerTree;
	for (const update of updates) {
		setAtInstancePath(next, update.path, update.value);
	}
	return next;
};
