import { type Document, ObjectId } from "@deps";
import { accident, incident_report } from "../../../mod.ts";
import { type MyContext, throwError } from "@lib";
import {
	getOrgReportBase,
	isManagerViewer,
	isOrgLeaderLevel,
} from "../../accident/reportScope.ts";
import { isReportArchived } from "./admin/store.ts";
import { toAsciiDigits } from "../../shared/reviewEditPolicy.ts";

/**
 * The one review state machine, shared by `incident_report.reviewReport` (one
 * report) and `incident_report.reviewReports` (a batch).
 *
 * Extracted rather than duplicated so the two surfaces cannot drift: a reviewer
 * acting on one row must not get a different answer from the same action applied
 * to forty. Every guard, table and history field below is copied verbatim from the
 * act that used to own them.
 */

type ActorUser = MyContext["user"];

/** Either report model. Both carry the same `sync_status`/`review_status` shape. */
export type ReviewModel = Pick<
	typeof incident_report,
	"findOne" | "findOneAndUpdate"
>;

/** What the transition reads off a report before it decides anything. */
type StoredReviewRow = {
	_id: ObjectId;
	report_id?: string;
	review_status?: string;
	sync_status?: string;
	synced_at?: Date;
	sketch_series?: string;
	sketch_serial?: string;
};

const REJECT_CODES = ["duplicate", "invalid", "out_of_scope", "other"] as const;

const REJECT_LABELS: Record<string, string> = {
	duplicate: "گزارش تکراری",
	invalid: "گزارش نامعتبر",
	out_of_scope: "خارج از محدوده مسئولیت",
	other: "سایر",
};

const SKETCH_REQUIRED_MESSAGE =
	"برای تکمیل گزارش، شماره سری و سریال کروکی الزامی است";

const transitions: Record<string, string[]> = {
	submitted: ["start_review"],
	under_review: ["return", "reject", "approve"],
	rejected: ["restore"],
	approved: ["complete"],
};

const actionStatus: Record<string, string> = {
	start_review: "under_review",
	return: "returned",
	reject: "rejected",
	restore: "under_review",
	approve: "approved",
	complete: "completed",
};

/**
 * The sync states a report may be reviewed in.
 *
 * A report can only reach the server by arriving, so `synced` and `queued` both
 * mean the console is holding it. `queued` is a row filed before the arrival
 * instant was recorded — an older build of the app, or a row the control centre
 * typed in itself — and it is reviewable because the alternative is a report that
 * no one can ever review: a Patrol may only write `draft|queued`, and no console
 * action writes `synced`. Starting its review *is* the acknowledgement, so the
 * transition promotes it (see the update below) instead of refusing it.
 *
 * `draft`, `syncing` and `rejected` are refused: a draft has not been filed, a
 * `syncing` row is mid-retry and will settle, and a `rejected` row is waiting on
 * the reporter's correction rather than on the reviewer.
 */
const REVIEWABLE_SYNC = ["synced", "queued"];

export type ReviewOutcome =
	| { ok: true; review_status?: string; doc?: unknown }
	| { ok: false; error: string };

/**
 * The guards that belong to the whole request rather than to one report: the
 * caller's role, and a reason when returning.
 *
 * Kept separate from the per-report body because the two surfaces report them
 * differently — `reviewReport` throws, and so does a batch (a caller who may not
 * review at all gets no per-row outcomes), while a row the state machine refuses
 * is only that row's business.
 */
const batchRefusal = (
	actor: ActorUser,
	action: string,
	reason?: string,
	rejectCode?: string,
	duplicateReportId?: string,
): { ok: false; error: string } | null => {
	if (!isManagerViewer(actor.level) && !isOrgLeaderLevel(actor.level)) {
		return { ok: false, error: "شما اجازه بررسی گزارش‌ها را ندارید" };
	}
	if (action === "return" && !reason?.trim()) {
		return { ok: false, error: "برای برگشت گزارش، ثبت دلیل الزامی است" };
	}
	if (action === "reject") {
		const code = rejectCode?.trim();
		if (!code || !(REJECT_CODES as readonly string[]).includes(code)) {
			return { ok: false, error: "دلیل رد گزارش را انتخاب کنید" };
		}
		if (code === "other" && !reason?.trim()) {
			return {
				ok: false,
				error: "برای رد با دلیل «سایر»، ثبت توضیح الزامی است",
			};
		}
		if (code === "duplicate" && !duplicateReportId?.trim()) {
			return { ok: false, error: "شماره پرونده مرجع را وارد کنید" };
		}
	}
	return null;
};

/**
 * Throw when the caller may not start this batch at all.
 *
 * Called before the scope is resolved and before any row is touched, so a caller
 * without permission learns that in one error rather than once per report.
 */
export const assertReviewBatchAllowed = ({
	actor,
	action,
	reason,
	rejectCode,
	duplicateReportId,
}: {
	actor: ActorUser;
	action: string;
	reason?: string;
	rejectCode?: string;
	duplicateReportId?: string;
}): void => {
	const refusal = batchRefusal(
		actor,
		action,
		reason,
		rejectCode,
		duplicateReportId,
	);
	if (refusal) throwError(refusal.error);
};

/** The scope every review action must run inside. */
export const reviewScopeFor = async (
	actor: ActorUser,
): Promise<Record<string, unknown>> => await getOrgReportBase(actor);

/**
 * Apply one transition to one report.
 *
 * `model` pins the collection. Left out, the id is looked for in `incident_report`
 * first and then in `accident`, because both share the review lifecycle and the
 * oversight console lists them as one stream — while a caller that names the model
 * keeps its own collection boundary.
 *
 * Returns a refusal instead of throwing: a batch must be able to report that one
 * row was refused without losing the rest — including when that row's own id is
 * malformed.
 */
export const applyReviewTransition = async ({
	model,
	reportId,
	action,
	reason,
	rejectCode,
	duplicateReportId,
	actor,
	scope,
	projection,
}: {
	model?: ReviewModel;
	reportId: string;
	action: string;
	reason?: string;
	rejectCode?: string;
	duplicateReportId?: string;
	actor: ActorUser;
	scope: Record<string, unknown>;
	/** What to return for the updated document; `_id` when the caller wants none. */
	projection?: Document;
}): Promise<ReviewOutcome> => {
	const refusal = batchRefusal(
		actor,
		action,
		reason,
		rejectCode,
		duplicateReportId,
	);
	if (refusal) return refusal;

	// `objectIdValidation` is `instance(ObjectId) || size(string(), 24)` — length only.
	// A 24-character string of non-hex characters passes both validators and then
	// makes `new ObjectId` throw a BSONError, which would escape this function and
	// take the rest of a batch with it. A malformed id is one row's problem, so it is
	// answered as one row's refusal.
	if (!ObjectId.isValid(reportId)) {
		return { ok: false, error: "شناسه گزارش نامعتبر است" };
	}

	const id = new ObjectId(reportId);
	const filters = { _id: id, ...scope };
	const readProjection = {
		_id: 1,
		report_id: 1,
		review_status: 1,
		sync_status: 1,
		synced_at: 1,
		sketch_series: 1,
		sketch_serial: 1,
	};

	let target: ReviewModel | null = null;
	let targetSource: "accident" | "incident_report" | null = null;
	let report: StoredReviewRow | null = null;
	const candidates: Array<[ReviewModel, "accident" | "incident_report"]> =
		model
			? [[model, model === incident_report ? "incident_report" : "accident"]]
			: [
				[incident_report as unknown as ReviewModel, "incident_report"],
				[accident as unknown as ReviewModel, "accident"],
			];
	for (const [candidate, source] of candidates) {
		const found = (await candidate.findOne({
			filters,
			projection: readProjection,
		})) as StoredReviewRow | null;
		if (found) {
			target = candidate;
			targetSource = source;
			report = found;
			break;
		}
	}
	if (!target || !report || !targetSource) {
		return { ok: false, error: "گزارش یافت نشد یا دسترسی ندارید" };
	}

	if (await isReportArchived(targetSource, report._id)) {
		return { ok: false, error: "این گزارش بایگانی‌شده است" };
	}

	const storedStatus = report.review_status;
	const current = (storedStatus || "submitted") as
		| "submitted"
		| "under_review"
		| "returned"
		| "approved"
		| "completed"
		| "rejected";
	if (!transitions[current]?.includes(action)) {
		return {
			ok: false,
			error: `تغییر وضعیت گزارش از ${current} امکان‌پذیر نیست`,
		};
	}
	if (!REVIEWABLE_SYNC.includes(report.sync_status ?? "")) {
		return {
			ok: false,
			error: "گزارش قبل از بررسی باید با موفقیت همگام‌سازی شود",
		};
	}

	if (action === "reject" && rejectCode === "duplicate") {
		const reference = duplicateReportId?.trim() ?? "";
		if (report.report_id && reference === report.report_id.trim()) {
			return { ok: false, error: "شماره پرونده مرجع نمی‌تواند همین گزارش باشد" };
		}
		const duplicateFilter = {
			report_id: reference,
			_id: { $ne: report._id },
			...scope,
		};
		const duplicate =
			(await incident_report.findOne({
				filters: duplicateFilter,
				projection: { _id: 1 },
			})) ??
				(await accident.findOne({
					filters: duplicateFilter,
					projection: { _id: 1 },
				}));
		if (!duplicate) {
			return { ok: false, error: "شماره پرونده مرجع یافت نشد" };
		}
	}
	if (action === "complete" && targetSource === "accident") {
		const series = toAsciiDigits(String(report.sketch_series ?? "").trim());
		const serial = toAsciiDigits(String(report.sketch_serial ?? "").trim());
		if (!/^\d{1,30}$/.test(series) || !/^\d{1,30}$/.test(serial)) {
			return { ok: false, error: SKETCH_REQUIRED_MESSAGE };
		}
	}

	const now = new Date();
	const nextStatus = actionStatus[action];
	const update: Record<string, unknown> = {
		review_status: nextStatus,
		reviewed_at: now,
		updatedAt: now,
	};
	// The acknowledgement half of the transition: a `queued` row becomes `synced`
	// as it enters review, because the reviewer holding it is the acknowledgement
	// it was waiting for. `synced_at` is written once, like everywhere else — a row
	// that already carries an instant keeps the moment it arrived.
	if (report.sync_status !== "synced") {
		update.sync_status = "synced";
		if (!report.synced_at) update.synced_at = now;
	}
	const unset: Record<string, string> = {};
	const note = reason?.trim();
	if (action === "return") {
		update.review_reason = note;
		unset.review_reject_reason = "";
		unset.review_duplicate_report_id = "";
	} else if (action === "reject") {
		const code = rejectCode?.trim() ?? "";
		update.review_reject_reason = code;
		if (note) update.review_reason = note;
		else unset.review_reason = "";
		if (code === "duplicate") {
			update.review_duplicate_report_id = duplicateReportId?.trim();
		} else {
			unset.review_duplicate_report_id = "";
		}
	} else {
		unset.review_reason = "";
		unset.review_reject_reason = "";
		unset.review_duplicate_report_id = "";
	}
	if (action === "complete") {
		update.completed_at = now;
		if (targetSource === "accident") {
			update.sketch_series = toAsciiDigits(
				String(report.sketch_series ?? "").trim(),
			);
			update.sketch_serial = toAsciiDigits(
				String(report.sketch_serial ?? "").trim(),
			);
		}
	}

	const historyEntry = {
		action: action === "start_review"
			? "started_review"
			: action === "return"
			? "returned"
			: action === "reject"
			? "rejected"
			: action === "restore"
			? "restored"
			: action === "approve"
			? "approved"
			: "completed",
		reason: action === "reject"
			? (note || REJECT_LABELS[rejectCode?.trim() ?? ""] || undefined)
			: action === "restore"
			? (note || undefined)
			: note,
		action_at: now,
		reviewer: {
			_id: new ObjectId(actor._id),
			first_name: actor.first_name ?? "",
			last_name: actor.last_name ?? "",
		},
	};

	// The stored status is part of the filter on purpose: a report that moved under
	// us (a second reviewer, or a resubmission) must not be transitioned twice.
	const doc = await target.findOneAndUpdate({
		filter: {
			_id: id,
			...(storedStatus
				? { review_status: current }
				: { review_status: { $exists: false } }),
		},
		update: {
			$set: update,
			$push: { review_history: historyEntry },
			...(Object.keys(unset).length ? { $unset: unset } : {}),
		} as any,
		projection: projection ?? { _id: 1 },
	});

	return { ok: true, review_status: nextStatus, doc };
};
