import { type ActFn, ObjectId } from "@deps";
import { coreApp, incident_report } from "../../../mod.ts";
import { type MyContext, throwError } from "@lib";
import { assertReviewAttachments } from "../../shared/reviewEditAttachments.ts";
import {
	isReviewEditorLevel,
	reviewEditRefusal,
	reviewPatchValueError,
} from "../../shared/reviewEditPolicy.ts";
import { splitReviewRelations } from "../../shared/reviewRelations.ts";
import { reviewScopeFor } from "../oversight/reviewTransition.ts";
import { ADMIN_MESSAGES } from "../../shared/reviewAdminPolicy.ts";
import { isReportArchived } from "../oversight/admin/store.ts";

const NOT_FOUND = "گزارش یافت نشد یا دسترسی ندارید";
const STALE =
	"گزارش هم‌زمان تغییر کرده است. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.";
const SAVE_FAILED = "ویرایش گزارش انجام نشد. دوباره تلاش کنید.";
const FORBIDDEN = "شما اجازه ویرایش گزارش‌های بررسی را ندارید";

type RelationPayload = { _ids: ObjectId | ObjectId[] };

const applyRelation = async (
	id: ObjectId,
	relation: string,
	payload: RelationPayload,
) => {
	const raw = payload._ids;
	const isSinglePayload = !Array.isArray(raw);
	if (isSinglePayload) {
		await incident_report.addRelation({
			filters: { _id: id },
			relations: { [relation]: { _ids: raw } } as never,
			replace: true,
			projection: { _id: 1 },
		});
		return;
	}

	const nextIds = raw;
	const currentDoc = await incident_report.findOne({
		filters: { _id: id },
		projection: { [relation]: { _id: 1 } },
	}) as Record<string, unknown> | null;
	const currentValue = currentDoc?.[relation];
	const currentIsArray = Array.isArray(currentValue);
	const currentIds: ObjectId[] = currentIsArray
		? (currentValue as Array<{ _id?: ObjectId }>)
			.map((row) => row?._id)
			.filter((value): value is ObjectId => Boolean(value))
		: (currentValue as { _id?: ObjectId } | undefined)?._id
		? [(currentValue as { _id: ObjectId })._id]
		: [];

	if (currentIds.length > 0) {
		await incident_report.removeRelation({
			filters: { _id: id },
			relations: {
				[relation]: {
					_ids: currentIsArray ? currentIds : currentIds[0],
				},
			} as never,
			projection: { _id: 1 },
		});
	}
	if (nextIds.length > 0) {
		await incident_report.addRelation({
			filters: { _id: id },
			relations: { [relation]: { _ids: nextIds } } as never,
			replace: true,
			projection: { _id: 1 },
		});
	}
};

export const reviewUpdateFn: ActFn = async (body) => {
	const { set, get } = body.details;
	const { user }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;
	const { _id, expectedUpdatedAt, patch } = set as {
		_id: string | ObjectId;
		expectedUpdatedAt: Date;
		patch: Record<string, unknown>;
	};

	if (!isReviewEditorLevel(user.level)) return throwError(FORBIDDEN);
	if (!ObjectId.isValid(_id)) return throwError(NOT_FOUND);
	const id = new ObjectId(_id as string);
	const scope = await reviewScopeFor(user);

	const existing = await incident_report.findOne({
		filters: { _id: id, ...scope },
		projection: {
			_id: 1,
			review_status: 1,
			updatedAt: 1,
			attachments: { _id: 1 },
		},
	}) as {
		_id: ObjectId;
		review_status?: string;
		updatedAt?: Date;
		attachments?: Array<{ _id?: ObjectId }>;
	} | null;
	if (!existing) return throwError(NOT_FOUND);
	if (await isReportArchived("incident_report", id)) {
		return throwError(ADMIN_MESSAGES.archiveLocked);
	}

	const keys = Object.keys(patch ?? {});
	const refusal = reviewEditRefusal({
		source: "incident_report",
		status: existing.review_status,
		keys,
	});
	if (refusal) return throwError(refusal);
	const valueError = reviewPatchValueError("incident_report", patch ?? {});
	if (valueError) return throwError(valueError);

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

	if (Array.isArray(patch.attachmentsIds)) {
		await assertReviewAttachments({
			source: "incident_report",
			currentIds: (existing.attachments ?? [])
				.map((row) => String(row._id ?? ""))
				.filter(Boolean),
			nextIds: (patch.attachmentsIds as unknown[]).map((id) =>
				String(id)
			),
			actorId: String(user._id),
		});
	}

	const { doc, relations } = splitReviewRelations(
		"incident_report",
		patch,
	);
	const updateSet: Record<string, unknown> = { updatedAt: new Date() };
	const updateUnset: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(doc)) {
		if (value === null) updateUnset[key] = "";
		else if (value !== undefined) updateSet[key] = value;
	}

	const update: Record<string, unknown> = { $set: updateSet };
	if (Object.keys(updateUnset).length > 0) update.$unset = updateUnset;

	const updated = await incident_report.findOneAndUpdate({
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
		const current = await incident_report.findOne({
			filters: { _id: id, ...scope },
			projection: { _id: 1, review_status: 1, updatedAt: 1 },
		}) as {
			_id: ObjectId;
			review_status?: string;
			updatedAt?: Date;
		} | null;
		if (!current) return throwError(NOT_FOUND);
		const currentTime = current.updatedAt
			? new Date(current.updatedAt).getTime()
			: NaN;
		if (currentTime !== expectedTime) return throwError(STALE);
		const currentRefusal = reviewEditRefusal({
			source: "incident_report",
			status: current.review_status,
			keys,
		});
		if (currentRefusal) return throwError(currentRefusal);
		return throwError(SAVE_FAILED);
	}

	for (const [relation, payload] of Object.entries(relations)) {
		await applyRelation(id, relation, payload as RelationPayload);
	}

	return await incident_report.findOne({
		filters: { _id: id, ...scope },
		projection: get,
	});
};
