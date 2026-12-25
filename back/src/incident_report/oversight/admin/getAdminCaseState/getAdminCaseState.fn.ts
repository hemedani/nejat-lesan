import { type ActFn } from "@deps";
import { throwError } from "@lib";
import { ADMIN_MESSAGES } from "../../../../shared/reviewAdminPolicy.ts";
import { archiveStateFor, resolveReport } from "../store.ts";

export const getAdminCaseStateFn: ActFn = async (body) => {
	const set = (body.details.set ?? {}) as Record<string, unknown>;
	const report = await resolveReport(
		typeof set.source === "string" ? set.source : undefined,
		typeof set._id === "string" ? set._id : String(set._id ?? ""),
	);
	if (!report) return throwError(ADMIN_MESSAGES.reportNotFound);

	const state = await archiveStateFor(report.source, report.doc._id);
	return {
		archived: state.archived,
		archive: state.archived
			? {
				reason: state.reason ?? "",
				by: state.by ?? "—",
				at: state.at ?? "",
			}
			: null,
	};
};
