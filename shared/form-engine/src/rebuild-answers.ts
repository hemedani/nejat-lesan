import { findNode } from "./traverse.ts";
import type { AnswerTree, AnswerValue, FormDefinition } from "./types.ts";

type Row = {
	question_key?: string;
	model_name?: string;
	answer_id?: string;
	answer_ids?: string[];
	answer_name?: string;
	answer_names?: string[];
	value?: string;
};

type Segment = { key: string; index?: number };

const parsePath = (path: string): Segment[] =>
	path.split(".").map((part) => {
		const match = /^([^\[\]]+)(?:\[(\d+)\])?$/.exec(part);
		if (!match) return { key: part };
		return {
			key: match[1],
			index: match[2] === undefined ? undefined : Number(match[2]),
		};
	});

const pathTokens = (segments: Segment[]): Array<string | number> => {
	const tokens: Array<string | number> = [];
	for (const segment of segments) {
		tokens.push(segment.key);
		if (segment.index !== undefined) tokens.push(segment.index);
	}
	return tokens;
};

const setAtPath = (
	root: Record<string, unknown>,
	segments: Segment[],
	value: unknown,
): void => {
	const tokens = pathTokens(segments);
	const assign = (container: Record<string, unknown> | unknown[], pos: number): void => {
		const token = tokens[pos];
		const last = pos === tokens.length - 1;
		if (last) {
			(container as Record<string | number, unknown>)[token] = value;
			return;
		}
		const next = tokens[pos + 1];
		const existing = (container as Record<string | number, unknown>)[token];
		if (typeof next === "number") {
			if (!Array.isArray(existing)) {
				(container as Record<string | number, unknown>)[token] = [];
			}
		} else if (
			typeof existing !== "object" || existing === null ||
			Array.isArray(existing)
		) {
			(container as Record<string | number, unknown>)[token] = {};
		}
		assign(
			(container as Record<string | number, unknown>)[token] as
				| Record<string, unknown>
				| unknown[],
			pos + 1,
		);
	};
	assign(root, 0);
};
export const rebuildAnswers = (
	definition: FormDefinition,
	rows: Row[],
): AnswerTree => {
	const tree: Record<string, unknown> = {};
	for (const row of rows) {
		const path = typeof row.question_key === "string" ? row.question_key : "";
		if (!path) continue;
		const segments = parsePath(path);
		const leafKey = segments[segments.length - 1]?.key;
		if (!leafKey) continue;
		const node = findNode(definition, leafKey);
		if (!node || node.kind !== "field") continue;
		const field = node as { type?: string };
		let value: AnswerValue | undefined;
		if (field.type === "file") {
			// A file answer is stored as server file ids. Rows that only carry
			// labels or local asset names cannot be joined to `attachments`, so
			// they are skipped rather than written into the tree as fake ids.
			if (Array.isArray(row.answer_ids) && row.answer_ids.length > 0) {
				value = [...row.answer_ids];
			} else if (
				typeof row.answer_id === "string" && row.answer_id.length > 0
			) {
				value = [row.answer_id];
			} else {
				continue;
			}
		} else if (Array.isArray(row.answer_ids) && row.answer_ids.length > 0) {
			value = [...row.answer_ids];
		} else if (typeof row.answer_id === "string" && row.answer_id.length > 0) {
			value = row.answer_id;
		} else if (Array.isArray(row.answer_names) && row.answer_names.length > 0) {
			value = [...row.answer_names];
		} else if (typeof row.value === "string") {
			value = row.value;
		} else if (typeof row.answer_name === "string") {
			value = row.answer_name;
		}
		if (value === undefined) continue;
		setAtPath(tree, segments, value);
	}
	return tree as AnswerTree;
};
