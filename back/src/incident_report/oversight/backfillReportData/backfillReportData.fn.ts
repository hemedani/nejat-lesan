import { type ActFn, ObjectId } from "@deps";
import { type MyContext, throwError } from "@lib";
import {
	type AnswerTree,
	type FieldNode,
	type FormDefinition,
	LEGACY_ACCIDENT_OPTION_ALIASES,
	normalizeLiteralAnswers,
	rebuildAnswers,
	walkNodes,
} from "@forms";
import {
	accident,
	coreApp,
	form_definition,
	incident_report,
} from "../../../../mod.ts";
import { resolveReportGeography } from "../../../shared/reportGeography.ts";
import {
	AIR_STATUS_TABLE,
	type BackfillAnswerRow,
	COLLISION_TYPE_TABLE,
	combineTehranDateTime,
	DIRECTION_TABLE,
	firstTextAnswer,
	INCIDENT_SEVERITY_TABLE,
	latestAnswerRows,
	LIGHT_STATUS_TABLE,
	POSITION_TABLE,
	resolveReferenceAnswer,
	resolveTextAnswer,
	toTehranDateString,
	TYPE_TABLE,
} from "../../../shared/reportBackfillMapping.ts";

type Source = "accident" | "incident_report";

const PER_FIELD_KEYS = [
	"organization",
	"road",
	"province",
	"city",
	"type",
	"collision_type",
	"light_status",
	"air_statuses",
	"position",
	"lane",
	"travel_direction",
	"officer_cause_description",
	"date_time",
	"form_provenance",
	"form_answers",
	"incident_severity",
	"description",
] as const;

type PerFieldKey = typeof PER_FIELD_KEYS[number];

const UNMATCHED_BUCKETS = [
	"type",
	"collision",
	"light",
	"air",
	"weather",
	"position",
	"direction",
	"incident_severity",
] as const;

type UnmatchedBucket = typeof UNMATCHED_BUCKETS[number];

const EMPTY_ERRORS = 20;
const EMPTY_UNRESOLVED = 50;
const PAGE_SIZE = 100;

type Summary = {
	dryRun: boolean;
	scanned: number;
	changed: number;
	skipped: number;
	errors: Array<{ target: string; id: string; error: string }>;
	unresolvedGeography: Array<{
		target: string;
		id: string;
		missing: string[];
	}>;
	unmatchedValues: Record<string, Record<string, number>>;
	perField: Record<string, number>;
};

type RelationPlan = { ids: string[]; multi: boolean };

type RelationValue =
	| { _id?: ObjectId | string }
	| Array<{ _id?: ObjectId | string }>
	| null
	| undefined;

const relId = (value: RelationValue): string | null => {
	if (!value) return null;
	if (Array.isArray(value)) {
		const first = value[0]?._id;
		return first ? String(first) : null;
	}
	const id = value._id;
	return id ? String(id) : null;
};

const relIds = (value: RelationValue): string[] => {
	if (!value) return [];
	if (Array.isArray(value)) {
		return value
			.map((row) => row?._id)
			.filter((id): id is ObjectId | string => Boolean(id))
			.map(String);
	}
	return value._id ? [String(value._id)] : [];
};

const isBlank = (value: unknown): boolean =>
	typeof value !== "string" || value.trim() === "";

const isEmptyObject = (value: unknown): boolean => {
	if (value === null || value === undefined) return true;
	if (typeof value !== "object") return true;
	if (Array.isArray(value)) return value.length === 0;
	return Object.keys(value as Record<string, unknown>).length === 0;
};

const normalizeRows = (rows: unknown): BackfillAnswerRow[] => {
	if (!Array.isArray(rows)) return [];
	return rows.map((raw) => {
		const row = (raw ?? {}) as Record<string, unknown>;
		const answerIds = Array.isArray(row.answer_ids)
			? row.answer_ids
				.filter((id) =>
					id !== null && id !== undefined && String(id) !== ""
				)
				.map(String)
			: undefined;
		return {
			step_key: typeof row.step_key === "string"
				? row.step_key
				: undefined,
			question_key: typeof row.question_key === "string"
				? row.question_key
				: undefined,
			model_name: typeof row.model_name === "string"
				? row.model_name
				: undefined,
			answer_id: row.answer_id !== null && row.answer_id !== undefined &&
					String(row.answer_id) !== ""
				? String(row.answer_id)
				: undefined,
			answer_ids: answerIds,
			answer_name: typeof row.answer_name === "string"
				? row.answer_name
				: undefined,
			answer_names: Array.isArray(row.answer_names)
				? row.answer_names.filter((v) =>
					typeof v === "string"
				) as string[]
				: undefined,
			value: typeof row.value === "string" ? row.value : undefined,
		};
	});
};

const ACCIDENT_PROJECTION = {
	_id: 1,
	createdAt: 1,
	date_of_accident: 1,
	location: 1,
	travel_direction: 1,
	officer_cause_description: 1,
	form_definition_id: 1,
	form_title: 1,
	form_icon: 1,
	form_version: 1,
	form_answers: 1,
	dynamic_answers: 1,
	"organization._id": 1,
	"road._id": 1,
	"province._id": 1,
	"city._id": 1,
	"type._id": 1,
	"collision_type._id": 1,
	"light_status._id": 1,
	"air_statuses._id": 1,
	"position._id": 1,
	"lane._id": 1,
};

const INCIDENT_PROJECTION = {
	_id: 1,
	createdAt: 1,
	occurred_at: 1,
	location: 1,
	description: 1,
	travel_direction: 1,
	form_definition_id: 1,
	form_title: 1,
	form_icon: 1,
	form_version: 1,
	form_answers: 1,
	dynamic_answers: 1,
	"organization._id": 1,
	"road._id": 1,
	"province._id": 1,
	"city._id": 1,
	"position._id": 1,
	"light_status._id": 1,
	"air_statuses._id": 1,
	"incident_severity._id": 1,
};

type FormRow = {
	_id: ObjectId;
	name?: string;
	icon?: string;
	version?: number;
	status?: string;
	definition?: FormDefinition;
	createdAt?: Date;
};

type Doc = Record<string, unknown> & { _id: ObjectId };

type DocPlan = {
	set: Record<string, unknown>;
	relations: Record<string, RelationPlan>;
	counts: Partial<Record<PerFieldKey, number>>;
	unmatched: Array<
		{ bucket: UnmatchedBucket | UnmatchedBucket[]; raw: string }
	>;
	missing: string[];
};

const emptyPlan = (): DocPlan => ({
	set: {},
	relations: {},
	counts: {},
	unmatched: [],
	missing: [],
});

const bump = (plan: DocPlan, key: PerFieldKey): void => {
	plan.counts[key] = (plan.counts[key] ?? 0) + 1;
};

const recordUnmatched = (
	plan: DocPlan,
	bucket: UnmatchedBucket | UnmatchedBucket[],
	raw: string,
): void => {
	plan.unmatched.push({ bucket, raw });
};

const formCreatedAt = (row: FormRow): Date =>
	row.createdAt instanceof Date ? row.createdAt : row._id.getTimestamp();

const selectFormForOrgAt = async (
	orgId: string | null,
	at: Date,
): Promise<FormRow | null> => {
	if (!orgId) return null;
	const rows = await form_definition
		.find({
			filters: {
				"organization._id": new ObjectId(orgId),
				form_kind: "accident",
			},
			projection: {
				_id: 1,
				name: 1,
				icon: 1,
				version: 1,
				status: 1,
				definition: 1,
				createdAt: 1,
				updatedAt: 1,
			},
		})
		.sort({ _id: 1 })
		.toArray() as unknown as FormRow[];
	if (rows.length === 0) return null;
	const ordered = rows.slice().sort((a, b) =>
		formCreatedAt(a).getTime() - formCreatedAt(b).getTime()
	);
	const eligible = ordered.filter((row) =>
		formCreatedAt(row).getTime() <= at.getTime()
	);
	return eligible[eligible.length - 1] ?? ordered[0];
};

const reportCreatedAt = (doc: Doc): Date => {
	if (doc.createdAt instanceof Date) return doc.createdAt;
	if (typeof doc.createdAt === "string") {
		const parsed = new Date(doc.createdAt);
		if (Number.isFinite(parsed.getTime())) return parsed;
	}
	return doc._id.getTimestamp();
};

const loadFormById = async (formId: string): Promise<FormRow | null> => {
	if (!ObjectId.isValid(formId)) return null;
	const row = await form_definition.findOne({
		filters: { _id: new ObjectId(formId) },
		projection: { _id: 1, definition: 1, name: 1, version: 1, status: 1 },
	}) as unknown as FormRow | null;
	return row ?? null;
};

const planGeography = async (
	plan: DocPlan,
	doc: Doc,
	args: {
		defaultOrganizationId?: ObjectId;
		defaultRoadId?: ObjectId;
	},
): Promise<string | null> => {
	const existingOrg = relId(doc.organization as RelationValue);
	const existingRoad = relId(doc.road as RelationValue);
	const existingProvince = relId(doc.province as RelationValue);
	const existingCity = relId(doc.city as RelationValue);
	const resolved = await resolveReportGeography({
		roadId: existingRoad ?? args.defaultRoadId?.toString() ?? null,
		organizationId: existingOrg ?? args.defaultOrganizationId?.toString() ??
			null,
		provinceId: existingProvince,
		cityId: existingCity,
	});
	const pairs: Array<
		[
			field: "organization" | "road" | "province" | "city",
			existing: string | null,
			next: string | null,
		]
	> = [
		["organization", existingOrg, resolved.organizationId],
		["road", existingRoad, resolved.roadId],
		["province", existingProvince, resolved.provinceId],
		["city", existingCity, resolved.cityId],
	];
	for (const [field, existing, next] of pairs) {
		if (!existing && next) {
			plan.relations[field] = { ids: [next], multi: false };
			bump(plan, field);
		} else if (!existing && !next) {
			plan.missing.push(field);
		}
	}
	return resolved.organizationId;
};

const REFERENCE_BUCKET: Partial<Record<PerFieldKey, UnmatchedBucket>> = {
	type: "type",
	collision_type: "collision",
	light_status: "light",
	air_statuses: "weather",
	position: "position",
	incident_severity: "incident_severity",
};

const applyReferenceField = (
	plan: DocPlan,
	args: {
		relation: string;
		target: PerFieldKey;
		row: BackfillAnswerRow | undefined;
		table: Record<string, string>;
		multi?: boolean;
		buckets?: UnmatchedBucket[];
	},
): void => {
	const result = resolveReferenceAnswer(
		args.row,
		args.table,
		Boolean(args.multi),
	);
	if (result.status === "ok") {
		plan.relations[args.relation] = {
			ids: result.ids,
			multi: Boolean(args.multi),
		};
		bump(plan, args.target);
	} else if (result.status === "unmatched") {
		const buckets: UnmatchedBucket[] = args.buckets ??
			[REFERENCE_BUCKET[args.target] ?? "position"];
		for (const bucket of buckets) recordUnmatched(plan, bucket, result.raw);
	}
};

const applyDirection = (
	plan: DocPlan,
	doc: Doc,
	row: BackfillAnswerRow | undefined,
): void => {
	if (!isBlank(doc.travel_direction)) return;
	const result = resolveTextAnswer(row, DIRECTION_TABLE);
	if (result.status === "ok") {
		plan.set.travel_direction = result.text;
		bump(plan, "travel_direction");
	} else if (result.status === "unmatched") {
		recordUnmatched(plan, "direction", result.raw);
	}
};

const applyDateTime = (
	plan: DocPlan,
	args: {
		field: "date_of_accident" | "occurred_at";
		stored: unknown;
		row: BackfillAnswerRow | undefined;
	},
): void => {
	const time = args.row?.value ?? args.row?.answer_name ?? "";
	const date = args.stored instanceof Date
		? args.stored
		: typeof args.stored === "string"
		? new Date(args.stored)
		: null;
	const combined = combineTehranDateTime(date, time);
	if (combined && (!date || combined.getTime() !== date.getTime())) {
		plan.set[args.field] = combined;
		bump(plan, "date_time");
	}
};

const locationAnswer = (
	value: unknown,
): { latitude: number; longitude: number } | undefined => {
	if (typeof value !== "object" || value === null) return undefined;
	const point = value as { type?: unknown; coordinates?: unknown };
	if (point.type !== "Point" || !Array.isArray(point.coordinates)) {
		return undefined;
	}
	const [longitude, latitude] = point.coordinates;
	if (
		typeof latitude !== "number" || typeof longitude !== "number" ||
		!Number.isFinite(latitude) || !Number.isFinite(longitude)
	) return undefined;
	return { latitude, longitude };
};

/**
 * Answers omitted from `dynamic_answers` by design still belong in the tree:
 * bound date fields never reach the dynamic snapshot, and `location` answers
 * are objects the snapshot cannot store. Reconstruct them from the typed
 * document columns so a rebuilt form validates and opens with its values.
 */
const enrichFormAnswers = (
	tree: AnswerTree,
	definition: FormDefinition,
	doc: Doc,
): AnswerTree => {
	const point = locationAnswer(doc.location);
	const dateText = toTehranDateString(doc.date_of_accident ?? doc.occurred_at);
	let next = tree;
	const add = (key: string, value: unknown): void => {
		if (value === undefined || next[key] !== undefined) return;
		if (next === tree) next = { ...tree };
		next[key] = value as never;
	};
	walkNodes(definition, tree, (node, meta) => {
		if (node.kind !== "field") return;
		if (meta.depth !== 0 || meta.scope.length > 0) return;
		const field = node as FieldNode;
		if (field.type === "location") add(field.key, point);
		if (
			field.type === "date" &&
			(field.key === "date_of_accident" ||
				(field.binding?.kind === "pure" &&
					field.binding.path === "date_of_accident"))
		) add(field.key, dateText);
	});
	return next;
};

const isPlainRecord = (
	value: unknown,
): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Fill gaps in the freshly rebuilt tree from the stored answers without ever
 * overriding a rebuilt value. Bound fields never reach `dynamic_answers`, so a
 * form with relation/pure bindings only survives a rebuild this way, while a
 * legacy report whose stored answers were written against another definition
 * still gets its values from the rows that defined it.
 */
const mergeMissing = (base: unknown, fill: unknown): unknown => {
	if (Array.isArray(base)) {
		if (!Array.isArray(fill)) return base;
		if (base.length === 0) return fill;
		return base.map((entry, index) => {
			if (index >= fill.length) return entry;
			if (isPlainRecord(entry) && isPlainRecord(fill[index])) {
				return mergeMissing(entry, fill[index]);
			}
			return entry;
		});
	}
	if (isPlainRecord(base) && isPlainRecord(fill)) {
		const out: Record<string, unknown> = { ...base };
		for (const [key, value] of Object.entries(fill)) {
			const current = out[key];
			if (current === undefined || current === null) {
				out[key] = value;
			} else if (
				(Array.isArray(current) && Array.isArray(value)) ||
				(isPlainRecord(current) && isPlainRecord(value))
			) {
				out[key] = mergeMissing(current, value);
			}
		}
		return out;
	}
	return base;
};

const stableStringify = (value: unknown): string => {
	if (Array.isArray(value)) {
		return `[${value.map(stableStringify).join(",")}]`;
	}
	if (isPlainRecord(value)) {
		const entries = Object.keys(value).sort().map((key) =>
			`${JSON.stringify(key)}:${stableStringify(value[key])}`
		);
		return `{${entries.join(",")}}`;
	}
	return value === undefined ? "null" : JSON.stringify(value);
};

const applyFormAnswers = (
	plan: DocPlan,
	doc: Doc,
	definition: FormDefinition | undefined,
	rows: BackfillAnswerRow[],
): void => {
	if (!definition) return;
	const existing = !isEmptyObject(doc.form_answers)
		? doc.form_answers as AnswerTree
		: undefined;
	if (!existing && rows.length === 0) return;
	const rebuilt = rebuildAnswers(definition, rows);
	const base = existing
		? mergeMissing(rebuilt, existing) as AnswerTree
		: rebuilt;
	const tree = normalizeLiteralAnswers(
		definition,
		enrichFormAnswers(base, definition, doc),
		LEGACY_ACCIDENT_OPTION_ALIASES,
	);
	const changed = existing
		? stableStringify(tree) !== stableStringify(existing)
		: Object.keys(tree).length > 0;
	if (changed) {
		plan.set.form_answers = tree;
		bump(plan, "form_answers");
	}
};

const planAccident = async (
	doc: Doc,
	args: {
		defaultOrganizationId?: ObjectId;
		defaultRoadId?: ObjectId;
	},
): Promise<DocPlan> => {
	const plan = emptyPlan();
	const orgId = await planGeography(plan, doc, args);
	const rows = normalizeRows(doc.dynamic_answers);
	const latest = latestAnswerRows(rows);

	if (!relId(doc.type as RelationValue)) {
		applyReferenceField(plan, {
			relation: "type",
			target: "type",
			row: latest.severity,
			table: TYPE_TABLE,
		});
	}
	if (!relId(doc.collision_type as RelationValue)) {
		applyReferenceField(plan, {
			relation: "collision_type",
			target: "collision_type",
			row: latest.collision,
			table: COLLISION_TYPE_TABLE,
		});
	}
	if (!relId(doc.light_status as RelationValue)) {
		applyReferenceField(plan, {
			relation: "light_status",
			target: "light_status",
			row: latest.lighting,
			table: LIGHT_STATUS_TABLE,
		});
	}
	if (relIds(doc.air_statuses as RelationValue).length === 0) {
		applyReferenceField(plan, {
			relation: "air_statuses",
			target: "air_statuses",
			row: latest.weather,
			table: AIR_STATUS_TABLE,
			multi: true,
			buckets: ["weather", "air"],
		});
	}

	const existingPosition = relId(doc.position as RelationValue);
	const existingLane = relId(doc.lane as RelationValue);
	let effectivePosition = existingPosition;
	if (!existingPosition) {
		const result = resolveReferenceAnswer(
			latest.lane,
			POSITION_TABLE,
			false,
		);
		if (result.status === "ok") {
			effectivePosition = result.ids[0];
			plan.relations.position = { ids: result.ids, multi: false };
			bump(plan, "position");
		} else if (result.status === "unmatched") {
			recordUnmatched(plan, "position", result.raw);
		}
	}
	if (!existingLane && effectivePosition) {
		plan.relations.lane = { ids: [effectivePosition], multi: false };
		bump(plan, "lane");
	}

	applyDirection(plan, doc, latest.direction);

	if (isBlank(doc.officer_cause_description)) {
		const cause = firstTextAnswer(latest, ["notes", "finalNotes"]);
		if (cause) {
			plan.set.officer_cause_description = cause;
			bump(plan, "officer_cause_description");
		}
	}

	applyDateTime(plan, {
		field: "date_of_accident",
		stored: doc.date_of_accident,
		row: latest.time_of_accident,
	});

	let definition: FormDefinition | undefined;
	const existingFormId = doc.form_definition_id
		? String(doc.form_definition_id)
		: null;
	if (rows.length > 0) {
		const selected = await selectFormForOrgAt(orgId, reportCreatedAt(doc));
		if (selected?._id) {
			const selectedId = String(selected._id);
			if (selectedId !== existingFormId) {
				plan.set.form_definition_id = selected._id;
				plan.set.form_title = selected.name ?? "";
				if (selected.icon) plan.set.form_icon = selected.icon;
				plan.set.form_version = selected.version ?? 1;
				bump(plan, "form_provenance");
			}
			definition = selected.definition;
		}
	}
	if (!definition && (existingFormId || plan.set.form_definition_id)) {
		const formId = existingFormId ??
			String(plan.set.form_definition_id as ObjectId);
		const loaded = await loadFormById(formId);
		definition = loaded?.definition;
	}
	applyFormAnswers(plan, doc, definition, rows);
	return plan;
};

const planIncident = async (
	doc: Doc,
	args: {
		defaultOrganizationId?: ObjectId;
		defaultRoadId?: ObjectId;
	},
): Promise<DocPlan> => {
	const plan = emptyPlan();
	await planGeography(plan, doc, args);
	const rows = normalizeRows(doc.dynamic_answers);
	const latest = latestAnswerRows(rows);

	if (!relId(doc.position as RelationValue)) {
		applyReferenceField(plan, {
			relation: "position",
			target: "position",
			row: latest.lane,
			table: POSITION_TABLE,
		});
	}
	if (!relId(doc.light_status as RelationValue)) {
		applyReferenceField(plan, {
			relation: "light_status",
			target: "light_status",
			row: latest.lighting,
			table: LIGHT_STATUS_TABLE,
		});
	}
	if (relIds(doc.air_statuses as RelationValue).length === 0) {
		applyReferenceField(plan, {
			relation: "air_statuses",
			target: "air_statuses",
			row: latest.weather,
			table: AIR_STATUS_TABLE,
			multi: true,
			buckets: ["weather", "air"],
		});
	}
	if (!relId(doc.incident_severity as RelationValue)) {
		applyReferenceField(plan, {
			relation: "incident_severity",
			target: "incident_severity",
			row: latest.severity,
			table: INCIDENT_SEVERITY_TABLE,
			buckets: ["incident_severity"],
		});
	}
	applyDirection(plan, doc, latest.direction);

	if (isBlank(doc.description)) {
		const description = firstTextAnswer(latest, [
			"description",
			"notes",
			"finalNotes",
		]);
		if (description) {
			plan.set.description = description;
			bump(plan, "description");
		}
	}

	applyDateTime(plan, {
		field: "occurred_at",
		stored: doc.occurred_at,
		row: latest.time_of_accident,
	});

	let definition: FormDefinition | undefined;
	if (doc.form_definition_id) {
		const loaded = await loadFormById(String(doc.form_definition_id));
		definition = loaded?.definition;
	}
	applyFormAnswers(plan, doc, definition, rows);
	return plan;
};

const applyPlan = async (
	source: Source,
	model: {
		findOneAndUpdate: (input: Record<string, unknown>) => Promise<unknown>;
		addRelation: (input: Record<string, unknown>) => Promise<unknown>;
	},
	id: ObjectId,
	plan: DocPlan,
): Promise<void> => {
	const hasRelations = Object.keys(plan.relations).length > 0;
	if (Object.keys(plan.set).length === 0 && !hasRelations) return;
	const set = { ...plan.set, updatedAt: new Date() };
	await model.findOneAndUpdate({
		filter: { _id: id },
		update: { $set: set },
		projection: { _id: 1 },
	});
	for (const [relation, entry] of Object.entries(plan.relations)) {
		const objectIds = entry.ids
			.filter((value) => ObjectId.isValid(value))
			.map((value) => new ObjectId(value));
		if (objectIds.length === 0) continue;
		await model.addRelation({
			filters: { _id: id },
			relations: {
				[relation]: {
					_ids: entry.multi ? objectIds : objectIds[0],
				},
			},
			projection: { _id: 1 },
		});
	}
};

export const backfillReportDataFn: ActFn = async (body) => {
	const set = (body.details.set ?? {}) as {
		dryRun?: boolean;
		limit?: number;
		reportIds?: Array<string | ObjectId>;
		defaultOrganizationId?: string | ObjectId;
		defaultRoadId?: string | ObjectId;
	};
	const context = coreApp.contextFns.getContextModel() as MyContext;
	if (context.user.level !== "Manager" && context.user.level !== "Ghost") {
		return throwError("شما اجازه دسترسی به این بخش را ندارید");
	}

	const dryRun = Boolean(set.dryRun);
	const limit = typeof set.limit === "number" && Number.isFinite(set.limit)
		? Math.max(0, Math.floor(set.limit))
		: undefined;
	const reportIds = Array.isArray(set.reportIds)
		? set.reportIds
			.filter((id) => ObjectId.isValid(String(id)))
			.map((id) => new ObjectId(String(id)))
		: undefined;
	const defaultOrganizationId = set.defaultOrganizationId &&
			ObjectId.isValid(String(set.defaultOrganizationId))
		? new ObjectId(String(set.defaultOrganizationId))
		: undefined;
	const defaultRoadId = set.defaultRoadId &&
			ObjectId.isValid(String(set.defaultRoadId))
		? new ObjectId(String(set.defaultRoadId))
		: undefined;

	const unmatchedValues: Record<string, Record<string, number>> = {};
	for (const bucket of UNMATCHED_BUCKETS) unmatchedValues[bucket] = {};
	const perField: Record<string, number> = {};
	for (const key of PER_FIELD_KEYS) perField[key] = 0;

	const summary: Summary = {
		dryRun,
		scanned: 0,
		changed: 0,
		skipped: 0,
		errors: [],
		unresolvedGeography: [],
		unmatchedValues,
		perField,
	};

	const targetList: Array<{
		source: Source;
		projection: Record<string, number>;
		planner: (doc: Doc, args: {
			defaultOrganizationId?: ObjectId;
			defaultRoadId?: ObjectId;
		}) => Promise<DocPlan>;
	}> = [
		{
			source: "accident",
			projection: ACCIDENT_PROJECTION,
			planner: planAccident,
		},
		{
			source: "incident_report",
			projection: INCIDENT_PROJECTION,
			planner: planIncident,
		},
	];

	for (const target of targetList) {
		const model = (target.source === "accident"
			? accident
			: incident_report) as unknown as {
				find: (input: Record<string, unknown>) => {
					sort: (spec: Record<string, number>) => {
						limit: (value: number) => {
							toArray: () => Promise<Doc[]>;
						};
					};
				};
				findOneAndUpdate: (
					input: Record<string, unknown>,
				) => Promise<unknown>;
				addRelation: (
					input: Record<string, unknown>,
				) => Promise<unknown>;
			};
		let lastId: ObjectId | null = null;

		while (true) {
			const remaining = limit !== undefined
				? limit - summary.scanned
				: PAGE_SIZE;
			if (limit !== undefined && remaining <= 0) {
				break;
			}
			const batchSize = Math.min(PAGE_SIZE, remaining);
			const idFilter: Record<string, unknown> = {};
			if (lastId) {
				idFilter.$gt = lastId;
			}
			if (reportIds && reportIds.length > 0) {
				idFilter.$in = reportIds;
			}
			const rows = await model.find({
				filters: Object.keys(idFilter).length > 0
					? { _id: idFilter }
					: {},
				projection: target.projection,
			}).sort({ _id: 1 }).limit(batchSize).toArray();
			if (rows.length === 0) {
				break;
			}

			for (const doc of rows) {
				summary.scanned++;
				try {
					const plan = await target.planner(doc, {
						defaultOrganizationId,
						defaultRoadId,
					});
					for (const [key, value] of Object.entries(plan.counts)) {
						summary.perField[key] = (summary.perField[key] ?? 0) +
							(value ?? 0);
					}
					for (const entry of plan.unmatched) {
						const buckets = Array.isArray(entry.bucket)
							? entry.bucket
							: [entry.bucket];
						for (const bucket of buckets) {
							const bucketMap = summary.unmatchedValues[bucket] ??
								(summary.unmatchedValues[bucket] = {});
							bucketMap[entry.raw] = (bucketMap[entry.raw] ?? 0) +
								1;
						}
					}
					if (plan.missing.length > 0) {
						if (
							summary.unresolvedGeography.length <
								EMPTY_UNRESOLVED
						) {
							summary.unresolvedGeography.push({
								target: target.source,
								id: doc._id.toString(),
								missing: plan.missing,
							});
						}
					}
					const changed = Object.keys(plan.set).length > 0 ||
						Object.keys(plan.relations).length > 0;
					if (!changed) {
						summary.skipped++;
						continue;
					}
					if (!dryRun) {
						await applyPlan(target.source, model, doc._id, plan);
					}
					summary.changed++;
				} catch (error) {
					if (summary.errors.length < EMPTY_ERRORS) {
						summary.errors.push({
							target: target.source,
							id: doc._id.toString(),
							error: error instanceof Error
								? error.message
								: String(error),
						});
					}
				}
			}

			lastId = rows[rows.length - 1]._id;
			if (rows.length < batchSize) {
				break;
			}
		}
	}

	return summary;
};
