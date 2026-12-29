import { type Document, ObjectId } from "@deps";
import {
	type AnswerTree,
	buildBindings,
	buildDynamicAnswers,
	type FormDefinition,
	LEGACY_ACCIDENT_OPTION_ALIASES,
	normalizeLiteralAnswers,
	validateForm,
} from "@forms";
import { getAllowedManagerOrgIds, type MyContext, throwError } from "@lib";
import { form_definition, organization } from "../../mod.ts";
import {
	isReviewEditorLevel,
	normalizeReviewSketchPatch,
	REVIEW_EDITABLE_KEYS,
	REVIEW_FIELD_LOCK_MESSAGE,
	reviewFormAnswersEditable,
	reviewPatchValueError,
} from "./reviewEditPolicy.ts";
import { splitReviewRelations } from "./reviewRelations.ts";
import { applyReviewRelations } from "./reviewRelationsApply.ts";
import { ADMIN_MESSAGES } from "./reviewAdminPolicy.ts";
import { reviewScopeFor } from "../incident_report/oversight/reviewTransition.ts";
import { isReportArchived } from "../incident_report/oversight/admin/store.ts";
import { resolveManualReferences } from "./manualReferenceAnswers.ts";

const NOT_FOUND = "گزارش یافت نشد یا دسترسی ندارید";
const STALE =
	"گزارش هم‌زمان تغییر کرده است. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.";
const SAVE_FAILED = "ویرایش گزارش انجام نشد. دوباره تلاش کنید.";
const FORBIDDEN = "شما اجازه ویرایش گزارش‌های بررسی را ندارید";
const NO_FORM = "این گزارش به فرمی متصل نیست";
const FORM_NOT_FOUND = "فرم این گزارش یافت نشد";
const INVALID_ANSWERS = "پاسخ‌های فرم معتبر نیستند";
const NON_EDITABLE_BINDING = "این فیلد در ویرایش بررسی قابل تغییر نیست";

type ReviewFormAnswersSource = "accident" | "incident_report";

/** Iran has observed no daylight saving since 2022 — a fixed +03:30 offset. */
const TEHRAN_OFFSET_MS = (3 * 60 + 30) * 60_000;
const ABSOLUTE_INSTANT_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

/**
 * The accident form stores a Tehran wall-clock `date_of_accident` (`YYYY-MM-DD`)
 * and `time_of_accident` (`HH:mm`) as separate answers, while the typed column
 * is an instant. Mirrors `toTehranIsoInstant` in the mobile mapper so a review
 * save keeps the stored instant aligned with the date/time the officer picked.
 */
const toAccidentInstant = (
	dateValue: unknown,
	timeValue: unknown,
): Date | undefined => {
	if (typeof dateValue !== "string") return undefined;
	const text = dateValue.trim();
	if (!text) return undefined;
	if (ABSOLUTE_INSTANT_RE.test(text)) {
		const instant = new Date(text);
		return Number.isNaN(instant.getTime()) ? undefined : instant;
	}
	const dateOnly = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
	const dateTime = dateOnly
		? null
		: /^(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/
			.exec(text);
	const match = dateOnly ?? dateTime;
	if (!match) return undefined;
	let hours = dateTime ? Number(dateTime[4]) : 0;
	let minutes = dateTime ? Number(dateTime[5]) : 0;
	const seconds = dateTime?.[6] ? Number(dateTime[6]) : 0;
	if (typeof timeValue === "string") {
		const timeMatch = /^(\d{1,2}):(\d{1,2})$/.exec(timeValue.trim());
		if (timeMatch) {
			hours = Number(timeMatch[1]);
			minutes = Number(timeMatch[2]);
		}
	}
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	if (
		month < 1 || month > 12 || day < 1 || day > 31 || hours > 23 ||
		minutes > 59 || seconds > 59
	) {
		return undefined;
	}
	return new Date(
		Date.UTC(year, month - 1, day, hours, minutes, seconds) -
			TEHRAN_OFFSET_MS,
	);
};

type NodeLike = {
	key?: string;
	kind?: string;
	type?: string;
	children?: NodeLike[];
};

const fieldPatterns = (
	definition: FormDefinition,
): { owned: Set<string>; files: Set<string> } => {
	const owned = new Set<string>();
	const files = new Set<string>();
	const walk = (nodes: NodeLike[] | undefined, prefix: string): void => {
		if (!Array.isArray(nodes)) return;
		for (const node of nodes) {
			const key = typeof node?.key === "string" ? node.key : "";
			if (!key) continue;
			const nodePath = prefix ? `${prefix}.${key}` : key;
			if (node.kind === "field") {
				owned.add(nodePath);
				if (node.type === "file") files.add(nodePath);
			} else if (node.kind === "group") {
				walk(node.children, nodePath);
			} else if (node.kind === "repeatable") {
				walk(node.children, `${nodePath}[]`);
			}
		}
	};
	for (const page of definition.pages ?? []) {
		for (const section of page.sections ?? []) walk(section.nodes, "");
	}
	return { owned, files };
};

const patternOfQuestionKey = (questionKey: string): string =>
	questionKey.replace(/\[\d+\]/g, "[]");

type ExistingRow = {
	_id: ObjectId;
	review_status?: string;
	updatedAt?: Date;
	form_definition_id?: ObjectId;
	dynamic_answers?: Array<Record<string, unknown>>;
	organization?: { _id?: ObjectId };
	road?: { _id?: ObjectId };
};

type DefinitionRecord = {
	_id?: ObjectId;
	name?: string;
	icon?: string;
	version?: number;
	form_kind?: string;
	definition?: FormDefinition;
	organization?: { _id?: ObjectId };
};

export const applyReviewFormAnswers = async ({
	source,
	model,
	_id,
	expectedUpdatedAt,
	answers,
	user,
	get,
	projection,
}: {
	source: ReviewFormAnswersSource;
	model: {
		findOne: (input: {
			filters: Record<string, unknown>;
			projection: Record<string, unknown>;
		}) => Promise<unknown>;
		findOneAndUpdate: (input: Record<string, unknown>) => Promise<unknown>;
		addRelation: (input: Record<string, unknown>) => Promise<unknown>;
		removeRelation: (input: Record<string, unknown>) => Promise<unknown>;
	};
	_id: string | ObjectId;
	expectedUpdatedAt: Date;
	answers: Record<string, unknown>;
	user: MyContext["user"];
	get: Document;
	projection?: Document;
}) => {
	if (!isReviewEditorLevel(user.level)) return throwError(FORBIDDEN);
	if (!ObjectId.isValid(String(_id))) return throwError(NOT_FOUND);
	const id = new ObjectId(String(_id));
	const scope = await reviewScopeFor(user);

	const existing = (await model.findOne({
		filters: { _id: id, ...scope },
		projection: {
			_id: 1,
			review_status: 1,
			updatedAt: 1,
			form_definition_id: 1,
			dynamic_answers: 1,
			"organization._id": 1,
			"road._id": 1,
		},
	})) as ExistingRow | null;
	if (!existing) return throwError(NOT_FOUND);
	if (await isReportArchived(source, id)) {
		return throwError(ADMIN_MESSAGES.archiveLocked);
	}

	const expectedDate = expectedUpdatedAt instanceof Date
		? expectedUpdatedAt
		: new Date(expectedUpdatedAt as unknown as string);
	const expectedTime = expectedDate.getTime();
	const loadedTime = existing.updatedAt
		? new Date(existing.updatedAt).getTime()
		: NaN;
	if (
		!Number.isFinite(expectedTime) || !Number.isFinite(loadedTime) ||
		expectedTime !== loadedTime
	) {
		return throwError(STALE);
	}

	if (!reviewFormAnswersEditable(existing.review_status)) {
		return throwError(REVIEW_FIELD_LOCK_MESSAGE);
	}

	// A report filed through the form engine already points at its definition.
	// A legacy report has none: bind it to the organization's active form for
	// this kind (its organization snapshot, or the owner of its road when the
	// snapshot is missing) and stamp that definition onto the report on save.
	let definitionRecord: DefinitionRecord | null = null;
	let bindLegacyForm = false;
	if (existing.form_definition_id) {
		definitionRecord = (await form_definition.findOne({
			filters: { _id: new ObjectId(existing.form_definition_id) },
			projection: {
				_id: 1,
				name: 1,
				icon: 1,
				version: 1,
				form_kind: 1,
				definition: 1,
				"organization._id": 1,
			},
		})) as DefinitionRecord | null;
		if (!definitionRecord) return throwError(FORM_NOT_FOUND);
	} else {
		let orgId = existing.organization?._id?.toString() ?? null;
		if (!orgId && existing.road?._id) {
			const owner = await organization.findOne({
				filters: { "road._id": new ObjectId(existing.road._id) },
				projection: { _id: 1 },
			});
			orgId = (owner as { _id?: ObjectId } | null)?._id?.toString() ?? null;
		}
		if (!orgId) return throwError(NO_FORM);
		definitionRecord = (await form_definition.findOne({
			filters: {
				"organization._id": new ObjectId(orgId),
				status: "active",
				form_kind: { $in: [source, null] },
			},
			projection: {
				_id: 1,
				name: 1,
				icon: 1,
				version: 1,
				form_kind: 1,
				definition: 1,
				"organization._id": 1,
			},
			options: { sort: { _id: -1 } },
		})) as DefinitionRecord | null;
		if (!definitionRecord) return throwError(FORM_NOT_FOUND);
		bindLegacyForm = true;
	}

	const definition = (definitionRecord.definition ?? {
		pages: [],
	}) as FormDefinition;
	const kind = definitionRecord.form_kind ?? "accident";
	if (kind !== source) return throwError(FORM_NOT_FOUND);

	if (!bindLegacyForm) {
		const reportOrgId = existing.organization?._id?.toString() ?? null;
		const definitionOrgId = definitionRecord.organization?._id?.toString() ??
			null;
		if (reportOrgId) {
			if (definitionOrgId !== reportOrgId) return throwError(FORM_NOT_FOUND);
		} else if (definitionOrgId) {
			const allowed = await getAllowedManagerOrgIds(user as never);
			if (allowed !== null && !allowed.includes(definitionOrgId)) {
				return throwError(FORM_NOT_FOUND);
			}
		}
	}

	const tree = normalizeLiteralAnswers(
		definition,
		(answers ?? {}) as AnswerTree,
		LEGACY_ACCIDENT_OPTION_ALIASES,
	);
	const validation = validateForm(definition, tree);
	if (validation.errors.length > 0) {
		const messages = validation.errors.slice(0, 3).map((issue) =>
			issue.message
		).join("؛ ");
		return throwError(`${INVALID_ANSWERS}: ${messages}`);
	}

	const resolved = await resolveManualReferences({
		definition,
		payload: tree,
		user,
	});
	const boundTree = resolved.payload as AnswerTree;

	const bindingPatch = buildBindings(definition, boundTree);
	const allowedFieldKeys = new Set(REVIEW_EDITABLE_KEYS[source].field);
	for (const key of Object.keys(bindingPatch)) {
		if (!allowedFieldKeys.has(key)) return throwError(NON_EDITABLE_BINDING);
	}
	const valueError = reviewPatchValueError(source, bindingPatch);
	if (valueError) return throwError(valueError);
	const normalizedPatch = normalizeReviewSketchPatch(source, bindingPatch);

	let split: ReturnType<typeof splitReviewRelations>;
	try {
		split = splitReviewRelations(source, normalizedPatch);
	} catch {
		return throwError(`${INVALID_ANSWERS}: شناسه گزینه نامعتبر است`);
	}
	const { doc, relations } = split;

	// The form's date + time answers are Tehran wall-clock values; the typed
	// column stores the instant they name.
	if (source === "accident") {
		const treeValues = boundTree as Record<string, unknown>;
		const instant = toAccidentInstant(
			treeValues.date_of_accident,
			treeValues.time_of_accident,
		);
		if (instant) doc.date_of_accident = instant;
	}

	const { owned, files: filePatterns } = fieldPatterns(definition);
	const existingRows = Array.isArray(existing.dynamic_answers)
		? existing.dynamic_answers
		: [];
	const preserved = existingRows.filter((row) => {
		const questionKey = typeof row?.question_key === "string"
			? row.question_key
			: "";
		if (!questionKey) return false;
		return !owned.has(patternOfQuestionKey(questionKey));
	});
	const existingByKey = new Map<string, Record<string, unknown>>();
	for (const row of existingRows) {
		const questionKey = typeof row?.question_key === "string"
			? row.question_key
			: "";
		if (questionKey) existingByKey.set(questionKey, row);
	}
	const sameIds = (stored: unknown, ids: string[]): boolean =>
		Array.isArray(stored) && stored.length === ids.length &&
		stored.every((entry, index) => String(entry) === ids[index]);
	const built = buildDynamicAnswers(definition, boundTree).map((row) => {
		if (!filePatterns.has(patternOfQuestionKey(row.question_key))) return row;
		const ids = (row.answer_ids ?? row.answer_names ?? []).filter(
			(entry): entry is string => typeof entry === "string",
		);
		const previous = existingByKey.get(row.question_key);
		if (previous && sameIds(previous.answer_ids, ids)) return previous;
		const next: Record<string, unknown> = { ...row, answer_ids: ids };
		delete next.answer_names;
		return next;
	});
	const nextDynamic = [...preserved, ...built];

	const updateSet: Record<string, unknown> = {
		...doc,
		form_answers: boundTree,
		dynamic_answers: nextDynamic,
		updatedAt: new Date(),
	};
	if (bindLegacyForm && definitionRecord._id) {
		updateSet.form_definition_id = definitionRecord._id;
		if (definitionRecord.name) updateSet.form_title = definitionRecord.name;
		if (definitionRecord.icon) updateSet.form_icon = definitionRecord.icon;
		if (typeof definitionRecord.version === "number") {
			updateSet.form_version = definitionRecord.version;
		}
	}
	const updateUnset: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(updateSet)) {
		if (value === null) {
			delete updateSet[key];
			updateUnset[key] = "";
		}
	}
	const update: Record<string, unknown> = { $set: updateSet };
	if (Object.keys(updateUnset).length > 0) update.$unset = updateUnset;

	const updated = await model.findOneAndUpdate({
		filter: {
			_id: id,
			...scope,
			...(existing.review_status
				? { review_status: existing.review_status }
				: { review_status: { $exists: false } }),
			updatedAt: existing.updatedAt,
		} as never,
		update: update as never,
		projection: { _id: 1 },
	});
	if (!updated) {
		const current = (await model.findOne({
			filters: { _id: id, ...scope },
			projection: { _id: 1, review_status: 1, updatedAt: 1 },
		})) as {
			_id: ObjectId;
			review_status?: string;
			updatedAt?: Date;
		} | null;
		if (!current) return throwError(NOT_FOUND);
		const currentTime = current.updatedAt
			? new Date(current.updatedAt).getTime()
			: NaN;
		if (currentTime !== expectedTime) return throwError(STALE);
		if (!reviewFormAnswersEditable(current.review_status)) {
			return throwError(REVIEW_FIELD_LOCK_MESSAGE);
		}
		return throwError(SAVE_FAILED);
	}

	await applyReviewRelations(model as never, id, relations as never);

	return await model.findOne({
		filters: { _id: id, ...scope },
		projection: projection ?? get,
	});
};
