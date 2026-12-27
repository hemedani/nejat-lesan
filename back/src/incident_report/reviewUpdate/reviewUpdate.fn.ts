import { type ActFn, ObjectId } from "@deps";
import { coreApp, incident_report } from "../../../mod.ts";
import { type MyContext, throwError } from "@lib";
import { assertReviewAttachments } from "../../shared/reviewEditAttachments.ts";
import {
	isReviewEditorLevel,
	normalizeReviewSketchPatch,
	reviewEditRefusal,
	reviewPatchValueError,
} from "../../shared/reviewEditPolicy.ts";
import { splitReviewRelations } from "../../shared/reviewRelations.ts";
import { applyReviewRelations } from "../../shared/reviewRelationsApply.ts";
import { reviewScopeFor } from "../oversight/reviewTransition.ts";
import { ADMIN_MESSAGES } from "../../shared/reviewAdminPolicy.ts";
import { isReportArchived } from "../oversight/admin/store.ts";

const NOT_FOUND = "گزارش یافت نشد یا دسترسی ندارید";
const STALE =
	"گزارش هم‌زمان تغییر کرده است. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.";
const SAVE_FAILED = "ویرایش گزارش انجام نشد. دوباره تلاش کنید.";
const FORBIDDEN = "شما اجازه ویرایش گزارش‌های بررسی را ندارید";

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
	const normalizedPatch = normalizeReviewSketchPatch(
		"incident_report",
		patch ?? {},
	);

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

	if (Array.isArray(normalizedPatch.attachmentsIds)) {
		await assertReviewAttachments({
			source: "incident_report",
			currentIds: (existing.attachments ?? [])
				.map((row) => String(row._id ?? ""))
				.filter(Boolean),
			nextIds: (normalizedPatch.attachmentsIds as unknown[]).map((id) =>
				String(id)
			),
			actorId: String(user._id),
		});
	}

	const { doc, relations } = splitReviewRelations(
		"incident_report",
		normalizedPatch,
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

	await applyReviewRelations(
		incident_report as never,
		id,
		relations as never,
	);

	return await incident_report.findOne({
		filters: { _id: id, ...scope },
		projection: get,
	});
};
