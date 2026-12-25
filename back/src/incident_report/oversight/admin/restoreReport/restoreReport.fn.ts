import { type ActFn } from "@deps";
import { type MyContext, throwError } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import {
	ADMIN_ACTIONS,
	ADMIN_MESSAGES,
	archiveReasonError,
} from "../../../../shared/reviewAdminPolicy.ts";
import {
	ARCHIVE_ACTIVE_LABEL,
	ARCHIVE_CHANGE_PATH,
	ARCHIVE_HIDDEN_LABEL,
	archiveStateFor,
	resolveReport,
	writeAdminLog,
} from "../store.ts";

export const restoreReportFn: ActFn = async (body) => {
	const set = (body.details.set ?? {}) as Record<string, unknown>;
	const { user: actor }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;

	const reason = String(set.reason ?? "").trim();
	const reasonError = archiveReasonError(reason);
	if (reasonError) return throwError(reasonError);

	const report = await resolveReport(
		typeof set.source === "string" ? set.source : undefined,
		String(set._id ?? ""),
	);
	if (!report) return throwError(ADMIN_MESSAGES.reportNotFound);

	const state = await archiveStateFor(report.source, report.doc._id);
	if (!state.archived) return throwError(ADMIN_MESSAGES.archiveMissing);

	const { at } = await writeAdminLog({
		actorId: actor._id,
		action: ADMIN_ACTIONS.restore,
		entityType: report.source,
		entityId: String(report.doc._id),
		summary: reason,
		changes: [{
			path: ARCHIVE_CHANGE_PATH,
			before: ARCHIVE_HIDDEN_LABEL,
			after: ARCHIVE_ACTIVE_LABEL,
		}],
	});
	const by = `${actor.first_name ?? ""} ${actor.last_name ?? ""}`.trim() ||
		"—";
	return { archived: false, reason, by, at };
};
