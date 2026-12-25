import { type Document, ObjectId } from "@deps";
import {
	accident,
	collision_type,
	coreApp,
	equipment_damage,
	incident_report,
	operation_log,
	user,
	vehicle_type,
} from "../../../../mod.ts";
import {
	ADMIN_ACTIONS,
	ADMIN_ENTITY_TYPES,
	applyNumberingChanges,
	DEFAULT_NUMBERING,
	parseAuditChanges,
	reportTypeKey,
	reviewHistoryActionLabel,
	suggestReportNumber,
	type AdminAuditChange,
	type AdminNumbering,
} from "../../../shared/reviewAdminPolicy.ts";

/**
 * The admin state/audit stream, projected out of the existing `operation_log`
 * model.
 *
 * The report, user and base-list models carry no soft-delete, rejected or
 * active flag (and models are not ours to change), so every admin mutation is
 * an audit event and the current state — archive flags, numbering template,
 * annotations — is folded from those events. One stream keeps the admin
 * archive and the audit view provably in sync: there is no second store to
 * drift from what the history shows.
 */

export type AdminReportSource = "accident" | "incident_report";

export type AdminLogActor = {
	_id?: ObjectId | string;
	first_name?: string;
	last_name?: string;
};

export type AdminLogRow = {
	_id: ObjectId;
	action?: string;
	entity_type?: string;
	entity_id?: string;
	summary?: string;
	changes?: string;
	actor?: AdminLogActor | null;
	createdAt?: Date;
	updatedAt?: Date;
};

export type ArchiveState = {
	archived: boolean;
	reason?: string;
	by?: string;
	at?: string;
};

export type AdminReportDoc = {
	_id: ObjectId;
	report_id?: string;
	serial?: number;
	review_status?: string;
	sync_status?: string;
	incident_type?: string;
	facility_damage_dtos?: unknown[];
	equipment_damages?: unknown[];
	date_of_accident?: Date;
	reported_at?: Date;
	createdAt?: Date;
	updatedAt?: Date;
	form_title?: string;
	review_history?: Array<{
		action?: string;
		reason?: string;
		action_at?: Date;
		reviewer?: {
			_id?: ObjectId;
			first_name?: string;
			last_name?: string;
		};
	}>;
};

export type ResolvedReport = {
	source: AdminReportSource;
	doc: AdminReportDoc;
};

export type AdminAuditEvent = {
	id: string;
	action: string;
	user: string;
	at: string;
	note?: string;
	annotation?: string;
	changes?: Array<{ path: string; before: string; after: string }>;
	settings?: boolean;
	reportId?: string;
	reportNumber?: string;
	entityType?: string;
	entityId?: string;
};

export const REPORT_ENTITY_TYPES: AdminReportSource[] = [
	"accident",
	"incident_report",
];

export const ARCHIVE_LOGS_ACTIONS = [
	ADMIN_ACTIONS.archive,
	ADMIN_ACTIONS.restore,
];

export const ARCHIVE_CHANGE_PATH = "hidden";
export const ARCHIVE_ACTIVE_LABEL = "فعال";
export const ARCHIVE_HIDDEN_LABEL = "بایگانی‌شده";
export const RENUMBER_CHANGE_PATH = "شماره گزارش";
export const LIST_ENTITY_PREFIX = "list:";

export const ADMIN_AUDIT_CAP = 1000;
export const ADMIN_AUDIT_REPORT_LIMIT = 200;

const REPORT_PROJECTION: Document = {
	_id: 1,
	report_id: 1,
	serial: 1,
	review_status: 1,
	sync_status: 1,
	incident_type: 1,
	facility_damage_dtos: 1,
	equipment_damages: 1,
	date_of_accident: 1,
	reported_at: 1,
	createdAt: 1,
	updatedAt: 1,
	form_title: 1,
	review_history: 1,
};

export const isReportSource = (
	value: unknown,
): value is AdminReportSource =>
	value === "accident" || value === "incident_report";

const logsCollection = () => coreApp.odm.getCollection("operation_log");

export const toIso = (value: unknown): string => {
	const date = value instanceof Date ? value : new Date(value as string);
	return Number.isFinite(date.getTime())
		? date.toISOString()
		: new Date(0).toISOString();
};

export const actorName = (actor?: AdminLogActor | null): string => {
	const first = String(actor?.first_name ?? "").trim();
	const last = String(actor?.last_name ?? "").trim();
	return `${first} ${last}`.trim() || "—";
};

/** Every admin-action log, oldest first. */
export const readAdminLogs = async (): Promise<AdminLogRow[]> =>
	await logsCollection()
		.find({ action: { $in: Object.values(ADMIN_ACTIONS) } })
		.sort({ createdAt: 1, _id: 1 })
		.toArray() as unknown as AdminLogRow[];

/** Archive and restore events only, oldest first. */
export const readArchiveLogs = async (): Promise<AdminLogRow[]> =>
	await logsCollection()
		.find({
			action: { $in: ARCHIVE_LOGS_ACTIONS },
			entity_type: { $in: REPORT_ENTITY_TYPES },
		})
		.sort({ createdAt: 1, _id: 1 })
		.toArray() as unknown as AdminLogRow[];

export type WriteAdminLogInput = {
	actorId?: ObjectId | string;
	action: string;
	entityType: string;
	entityId: string | ObjectId;
	summary?: string;
	changes?: AdminAuditChange[] | unknown;
};

/**
 * Append one admin audit event. Unlike the fire-and-forget `logOperation`
 * helper this one lets a write failure surface: archive state and the numbering
 * template *are* their log rows, so swallowing the error would report success
 * for a change that never happened.
 */
export const writeAdminLog = async ({
	actorId,
	action,
	entityType,
	entityId,
	summary,
	changes,
}: WriteAdminLogInput): Promise<{ id: string; at: string }> => {
	const now = new Date();
	const actor = actorId ? new ObjectId(String(actorId)) : undefined;
	const inserted = await operation_log.insertOne({
		doc: {
			action,
			entity_type: entityType,
			entity_id: String(entityId),
			...(summary !== undefined ? { summary } : {}),
			...(changes !== undefined
				? { changes: JSON.stringify(changes) }
				: {}),
			createdAt: now,
			updatedAt: now,
		},
		relations: actor ? { actor: { _ids: actor } } : undefined,
		projection: { _id: 1 },
	}) as { _id?: ObjectId } | null;
	return { id: String(inserted?._id ?? ""), at: now.toISOString() };
};

/** Fold archive/restore events into the current state per report. */
export const archiveStateFromLogs = (
	logs: AdminLogRow[],
): Map<string, ArchiveState> => {
	const states = new Map<string, ArchiveState>();
	for (const log of logs) {
		if (!log.entity_id || !isReportSource(log.entity_type)) continue;
		const archived = log.action === ADMIN_ACTIONS.archive;
		const key = `${log.entity_type}:${log.entity_id}`;
		if (archived) {
			states.set(key, {
				archived: true,
				reason: log.summary ?? "",
				by: actorName(log.actor),
				at: toIso(log.createdAt),
			});
		} else {
			states.set(key, { archived: false });
		}
	}
	return states;
};

export const archiveStateMap = async (): Promise<
	Map<string, ArchiveState>
> => archiveStateFromLogs(await readArchiveLogs());

/** Every archived report id, both collections, for pipeline exclusion. */
export const archivedReportIds = async (): Promise<ObjectId[]> => {
	const states = await archiveStateMap();
	const ids: ObjectId[] = [];
	for (const [key, state] of states) {
		if (!state.archived) continue;
		const raw = key.slice(key.indexOf(":") + 1);
		if (ObjectId.isValid(raw)) ids.push(new ObjectId(raw));
	}
	return ids;
};

/**
 * Exclude archived reports from a scope match. `_id` is a globally unique
 * ObjectId, so one `$nin` after the union covers both branches — and the
 * wrapping `$and` keeps a scope that carries its own `$or` intact.
 */
export const withArchivedExclusion = (
	scope: Record<string, unknown>,
	archivedIds: ObjectId[],
): Record<string, unknown> => {
	if (!archivedIds.length) return scope;
	return { $and: [scope, { _id: { $nin: archivedIds } }] };
};

/** Latest archive state of one report (absent when never archived). */
export const archiveStateFor = async (
	source: AdminReportSource,
	id: string | ObjectId,
): Promise<ArchiveState> => {
	const logs = await logsCollection()
		.find({
			action: { $in: ARCHIVE_LOGS_ACTIONS },
			entity_type: source,
			entity_id: String(id),
		})
		.sort({ createdAt: 1, _id: 1 })
		.toArray() as unknown as AdminLogRow[];
	const state = archiveStateFromLogs(logs).get(
		`${source}:${String(id)}`,
	);
	return state ?? { archived: false };
};

export const isReportArchived = async (
	source: AdminReportSource,
	id: string | ObjectId,
): Promise<boolean> => {
	const rows = await logsCollection()
		.find({
			action: { $in: ARCHIVE_LOGS_ACTIONS },
			entity_type: source,
			entity_id: String(id),
		})
		.sort({ createdAt: -1, _id: -1 })
		.limit(1)
		.toArray() as unknown as AdminLogRow[];
	return rows[0]?.action === ADMIN_ACTIONS.archive;
};

/** Current numbering template: settings events folded over the seed defaults. */
export const currentNumbering = async (): Promise<AdminNumbering> => {
	const logs = await logsCollection()
		.find({
			action: ADMIN_ACTIONS.numbering,
			entity_type: ADMIN_ENTITY_TYPES.settings,
			entity_id: "numbering",
		})
		.sort({ createdAt: 1, _id: 1 })
		.toArray() as unknown as AdminLogRow[];
	let numbering: AdminNumbering = { ...DEFAULT_NUMBERING };
	for (const log of logs) {
		numbering = applyNumberingChanges(
			numbering,
			parseAuditChanges(log.changes),
		);
	}
	return numbering;
};

/** Look a report up in either collection, honouring a pinned source. */
export const resolveReport = async (
	source?: string | null,
	id?: string | ObjectId | null,
): Promise<ResolvedReport | null> => {
	const rawId = String(id ?? "");
	if (!ObjectId.isValid(rawId)) return null;
	const objectId = new ObjectId(rawId);
	const sources: AdminReportSource[] = isReportSource(source)
		? [source]
		: ["incident_report", "accident"];
	for (const candidate of sources) {
		const model = candidate === "accident" ? accident : incident_report;
		const doc = await model.findOne({
			filters: { _id: objectId },
			projection: REPORT_PROJECTION,
		}) as AdminReportDoc | null;
		if (doc) return { source: candidate, doc };
	}
	return null;
};

export const reportGroupTitle = (
	source: AdminReportSource,
	doc: AdminReportDoc,
): string => {
	if (source === "accident") return "تصادف";
	return String(doc.form_title ?? "").trim() || "گزارش";
};

export const reportLabel = (doc: AdminReportDoc): string =>
	String(doc.report_id ?? "").trim() ||
	(doc.serial !== undefined ? String(doc.serial) : String(doc._id));

/** Gregorian year of the report, used for the suggestion's `2256` block. */
export const reportYear = (doc: AdminReportDoc): number => {
	const date = doc.date_of_accident ?? doc.reported_at ?? doc.createdAt;
	const parsed = date instanceof Date ? date : new Date(date as never);
	return Number.isFinite(parsed.getTime())
		? parsed.getFullYear()
		: new Date().getFullYear();
};

export const reportTypeFor = (
	source: AdminReportSource,
	doc: AdminReportDoc,
) => reportTypeKey(source, doc as Record<string, unknown>);

export const suggestNumberForReport = async (
	source: AdminReportSource,
	doc: AdminReportDoc,
	numbering: AdminNumbering,
): Promise<{ proposal: string; sequence: number }> => {
	const existing = await takenReportNumbers();
	return suggestReportNumber({
		numbering,
		typeKey: reportTypeFor(source, doc),
		year: reportYear(doc),
		existing,
	});
};

/**
 * Every number a report may not take: current `report_id`s across both
 * collections plus every number seen in a previous renumber event (a retired
 * number stays retired).
 */
export const takenReportNumbers = async (): Promise<Set<string>> => {
	const taken = new Set<string>();
	for (const source of REPORT_ENTITY_TYPES) {
		const rows = await coreApp.odm.getCollection(source)
			.find({}, { projection: { report_id: 1 } })
			.toArray() as Array<{ report_id?: string }>;
		for (const row of rows) {
			const value = String(row.report_id ?? "").trim();
			if (value) taken.add(value);
		}
	}
	const renumberLogs = await logsCollection()
		.find({ action: ADMIN_ACTIONS.renumber })
		.toArray() as unknown as AdminLogRow[];
	for (const log of renumberLogs) {
		for (const change of parseAuditChanges(log.changes)) {
			if (change.path !== RENUMBER_CHANGE_PATH) continue;
			const before = String(change.before ?? "").trim();
			const after = String(change.after ?? "").trim();
			if (before) taken.add(before);
			if (after) taken.add(after);
		}
	}
	return taken;
};

export type AdminUserRow = {
	_id: string;
	first_name: string;
	last_name: string;
	level: string;
	is_active: boolean;
	personnel_code?: string;
};

export const readAdminUsers = async (): Promise<AdminUserRow[]> => {
	const rows = await user.find({
		filters: { level: { $in: ["Manager", "Ghost"] } },
		projection: {
			_id: 1,
			first_name: 1,
			last_name: 1,
			level: 1,
			is_active: 1,
			personnel_code: 1,
		},
	}).toArray() as Array<Record<string, unknown>>;
	const roleOrder: Record<string, number> = { Manager: 0, Ghost: 1 };
	return rows
		.map((row) => ({
			_id: String(row._id),
			first_name: String(row.first_name ?? ""),
			last_name: String(row.last_name ?? ""),
			level: String(row.level ?? ""),
			is_active: row.is_active !== false,
			...(row.personnel_code
				? { personnel_code: String(row.personnel_code) }
				: {}),
		}))
		.sort((a, b) => {
			const role =
				(roleOrder[a.level] ?? 9) - (roleOrder[b.level] ?? 9);
			if (role !== 0) return role;
			return `${a.first_name} ${a.last_name}`.localeCompare(
				`${b.first_name} ${b.last_name}`,
				"fa",
			);
		});
};

export type AdminListKey = "collision" | "equipment" | "vehicle";

/**
 * Resolved lazily: `back/mod.ts` imports the oversight setup while it is still
 * initialising, so touching the model consts at module-evaluation time would
 * read them before they are assigned.
 */
export const adminListModel = (list: AdminListKey) => {
	if (list === "collision") return collision_type;
	if (list === "equipment") return equipment_damage;
	return vehicle_type;
};

export const isAdminListKey = (value: unknown): value is AdminListKey =>
	value === "collision" || value === "equipment" || value === "vehicle";

export const readListItems = async (
	list: AdminListKey,
): Promise<Array<{ _id: string; label: string }>> => {
	const model = adminListModel(list);
	const rows = await model.find({
		filters: {},
		projection: { _id: 1, name: 1 },
	}).toArray() as Array<{ _id?: ObjectId; name?: string }>;
	return rows
		.map((row) => ({
			_id: String(row._id),
			label: String(row.name ?? ""),
		}))
		.sort((a, b) => a.label.localeCompare(b.label, "fa"));
};

/** Every admin audit event in scope, newest first, capped at 1000. */
export const getAdminAuditEvents = async ({
	reportId,
	source,
}: {
	reportId?: string;
	source?: string;
}): Promise<AdminAuditEvent[]> => {
	const allLogs = await readAdminLogs();

	// Latest annotation per target event. Read from the whole stream so a
	// case-scoped view still resolves annotations that live on another entity
	// type (and the global view resolves them across reports).
	const annotations = new Map<string, string>();
	for (const log of allLogs) {
		if (log.action !== ADMIN_ACTIONS.annotation) continue;
		const change = parseAuditChanges(log.changes).find((item) =>
			item.targetId
		);
		if (change?.targetId) annotations.set(change.targetId, change.after);
	}

	let report: ResolvedReport | null = null;
	let scopedLogs = allLogs;
	if (reportId) {
		report = await resolveReport(source, reportId);
		const entityTypes: AdminReportSource[] = report
			? [report.source]
			: isReportSource(source)
			? [source]
			: REPORT_ENTITY_TYPES;
		scopedLogs = allLogs.filter((log) =>
			isReportSource(log.entity_type) &&
			entityTypes.includes(log.entity_type) &&
			String(log.entity_id) === String(reportId)
		);
	}

	// Actor names are embedded with the log row, but a row whose actor relation
	// carried only an id still gets a name from the user collection.
	const missingActorIds: ObjectId[] = [];
	for (const log of scopedLogs) {
		if (actorName(log.actor) !== "—") continue;
		const id = String(log.actor?._id ?? "");
		if (ObjectId.isValid(id)) missingActorIds.push(new ObjectId(id));
	}
	const userNames = new Map<string, string>();
	if (missingActorIds.length) {
		const rows = await coreApp.odm.getCollection("user")
			.find(
				{ _id: { $in: missingActorIds } },
				{ projection: { _id: 1, first_name: 1, last_name: 1 } },
			)
			.toArray() as Array<{
				_id: ObjectId;
				first_name?: string;
				last_name?: string;
			}>;
		for (const row of rows) {
			userNames.set(
				String(row._id),
				`${row.first_name ?? ""} ${row.last_name ?? ""}`.trim() || "—",
			);
		}
	}

	// Report numbers for the report-scoped log rows.
	const reportNumberMap = new Map<string, string>();
	const idsBySource: Record<AdminReportSource, ObjectId[]> = {
		accident: [],
		incident_report: [],
	};
	for (const log of scopedLogs) {
		if (!isReportSource(log.entity_type) || !log.entity_id) continue;
		if (!ObjectId.isValid(log.entity_id)) continue;
		idsBySource[log.entity_type].push(new ObjectId(log.entity_id));
	}
	if (report) idsBySource[report.source].push(report.doc._id);
	for (const candidate of REPORT_ENTITY_TYPES) {
		const ids = idsBySource[candidate];
		if (!ids.length) continue;
		const rows = await coreApp.odm.getCollection(candidate)
			.find(
				{ _id: { $in: ids } },
				{ projection: { _id: 1, report_id: 1 } },
			)
			.toArray() as Array<{ _id: ObjectId; report_id?: string }>;
		for (const row of rows) {
			if (row.report_id) {
				reportNumberMap.set(
					`${candidate}:${String(row._id)}`,
					row.report_id,
				);
			}
		}
	}

	const events: AdminAuditEvent[] = scopedLogs.map((log) => {
		const id = String(log._id);
		const changes = parseAuditChanges(log.changes).map((change) => ({
			path: change.path,
			before: change.before,
			after: change.after,
		}));
		const reportScoped = isReportSource(log.entity_type);
		const key = reportScoped
			? `${log.entity_type}:${log.entity_id}`
			: "";
		const reportNumber = reportScoped
			? reportNumberMap.get(key)
			: undefined;
		const name = actorName(log.actor);
		const resolvedName = name !== "—"
			? name
			: userNames.get(String(log.actor?._id ?? "")) ?? "—";
		const note = String(log.summary ?? "").trim();
		return {
			id,
			action: String(log.action ?? ""),
			user: resolvedName,
			at: toIso(log.createdAt),
			...(note ? { note } : {}),
			...(annotations.has(id)
				? { annotation: annotations.get(id) }
				: {}),
			...(changes.length ? { changes } : {}),
			settings: log.entity_type === ADMIN_ENTITY_TYPES.settings,
			...(reportScoped
				? {
					reportId: String(log.entity_id ?? ""),
					...(reportNumber ? { reportNumber } : {}),
				}
				: {}),
			...(log.entity_type ? { entityType: log.entity_type } : {}),
			...(log.entity_id ? { entityId: String(log.entity_id) } : {}),
		};
	});

	// Review-history events are synthesised from the embedded arrays: one
	// report for a case scope, the most recently updated 200 per collection
	// globally.
	const reviewDocs: ResolvedReport[] = [];
	if (reportId) {
		if (report) reviewDocs.push(report);
	} else {
		for (const candidate of REPORT_ENTITY_TYPES) {
			const rows = await coreApp.odm.getCollection(candidate)
				.find(
					{},
					{
						projection: {
							_id: 1,
							report_id: 1,
							review_history: 1,
							updatedAt: 1,
						},
					},
				)
				.sort({ updatedAt: -1, _id: -1 })
				.limit(ADMIN_AUDIT_REPORT_LIMIT)
				.toArray() as unknown as AdminReportDoc[];
			for (const row of rows) {
				reviewDocs.push({ source: candidate, doc: row });
			}
		}
	}

	for (const { source: reportSource, doc } of reviewDocs) {
		const history = Array.isArray(doc.review_history)
			? doc.review_history
			: [];
		history.forEach((entry, index) => {
			const id = `${String(doc._id)}:review:${index}`;
			const reviewer = entry.reviewer;
			const name = `${
				String(reviewer?.first_name ?? "").trim()
			} ${String(reviewer?.last_name ?? "").trim()}`.trim();
			const reason = String(entry.reason ?? "").trim();
			const reportNumber = String(doc.report_id ?? "").trim();
			events.push({
				id,
				action: reviewHistoryActionLabel(entry.action),
				user: name || "—",
				at: toIso(entry.action_at),
				...(reason ? { note: reason } : {}),
				...(annotations.has(id)
					? { annotation: annotations.get(id) }
					: {}),
				settings: false,
				reportId: String(doc._id),
				...(reportNumber ? { reportNumber } : {}),
				entityType: reportSource,
				entityId: String(doc._id),
			});
		});
	}

	events.sort((a, b) => {
		const diff = new Date(b.at).getTime() - new Date(a.at).getTime();
		if (diff !== 0) return diff;
		return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
	});
	return events.slice(0, ADMIN_AUDIT_CAP);
};

/** Latest annotation note targeting one event id, if any. */
export const latestAnnotationFor = async (
	eventId: string,
): Promise<{ note: string; id: string } | null> => {
	const logs = await logsCollection()
		.find({ action: ADMIN_ACTIONS.annotation })
		.sort({ createdAt: 1, _id: 1 })
		.toArray() as unknown as AdminLogRow[];
	let found: { note: string; id: string } | null = null;
	for (const log of logs) {
		const change = parseAuditChanges(log.changes).find((item) =>
			item.targetId === eventId
		);
		if (change) found = { note: change.after, id: String(log._id) };
	}
	return found;
};

export const findAdminLogById = async (
	id: string,
): Promise<AdminLogRow | null> => {
	if (!ObjectId.isValid(id)) return null;
	const row = await logsCollection().findOne({
		_id: new ObjectId(id),
	}) as unknown as AdminLogRow | null;
	return row ?? null;
};

/**
 * Where an annotation log belongs: the target event's entity when the target
 * is a log row, the report's source when it is a synthesised review event, and
 * the caller's report hint as a last resort.
 */
export const resolveAnnotationTarget = async (
	eventId: string,
	hints: { reportId?: string; source?: string; targetAction?: string },
): Promise<{ entityType: string; entityId: string; action: string }> => {
	let entityType: string = ADMIN_ENTITY_TYPES.settings;
	let entityId = "audit";
	let action = String(hints.targetAction ?? "").trim();

	const targetLog = await findAdminLogById(eventId);
	if (targetLog) {
		entityType = String(
			targetLog.entity_type ?? ADMIN_ENTITY_TYPES.settings,
		);
		entityId = String(targetLog.entity_id ?? "audit");
		action = action || String(targetLog.action ?? "");
		return { entityType, entityId, action };
	}

	const reviewTarget = await reviewEventTarget(eventId);
	if (reviewTarget) {
		entityId = reviewTarget.reportId;
		if (reviewTarget.source) entityType = reviewTarget.source;
		action = action || reviewTarget.action;
		return { entityType, entityId, action };
	}

	if (hints.reportId) {
		const resolved = await resolveReport(hints.source, hints.reportId);
		if (resolved) {
			entityType = resolved.source;
			entityId = String(resolved.doc._id);
		} else {
			entityId = String(hints.reportId);
			if (isReportSource(hints.source)) entityType = hints.source;
		}
	}
	return { entityType, entityId, action };
};

/** Resolve the entity a review-history event id points at. */
export const reviewEventTarget = async (
	eventId: string,
): Promise<{
	reportId: string;
	source: AdminReportSource | null;
	action: string;
} | null> => {
	const match = /^([0-9a-fA-F]{24}):review:(\d+)$/.exec(eventId);
	if (!match) return null;
	const reportId = match[1];
	const index = Number(match[2]);
	const report = await resolveReport(null, reportId);
	if (!report) return { reportId, source: null, action: "" };
	const entry = report.doc.review_history?.[index];
	return {
		reportId,
		source: report.source,
		action: reviewHistoryActionLabel(entry?.action),
	};
};
