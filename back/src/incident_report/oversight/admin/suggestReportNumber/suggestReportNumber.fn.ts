import { type ActFn } from "@deps";
import { throwError } from "@lib";
import { ADMIN_MESSAGES } from "../../../../shared/reviewAdminPolicy.ts";
import {
	currentNumbering,
	isReportArchived,
	resolveReport,
	suggestNumberForReport,
} from "../store.ts";

export const suggestReportNumberFn: ActFn = async (body) => {
	const set = (body.details.set ?? {}) as Record<string, unknown>;
	const report = await resolveReport(
		typeof set.source === "string" ? set.source : undefined,
		String(set._id ?? ""),
	);
	if (!report) return throwError(ADMIN_MESSAGES.reportNotFound);

	if (await isReportArchived(report.source, report.doc._id)) {
		return throwError(ADMIN_MESSAGES.archiveRenumber);
	}

	const numbering = await currentNumbering();
	const { proposal, sequence } = await suggestNumberForReport(
		report.source,
		report.doc,
		numbering,
	);
	return {
		current: String(report.doc.report_id ?? ""),
		proposal,
		sequence,
		numbering,
	};
};
