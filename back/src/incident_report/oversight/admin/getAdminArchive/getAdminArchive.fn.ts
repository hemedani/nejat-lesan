import { type ActFn } from "@deps";
import {
	archiveStateMap,
	type AdminReportSource,
	type AdminReportDoc,
	reportGroupTitle,
	resolveReport,
} from "../store.ts";

export const getAdminArchiveFn: ActFn = async () => {
	const states = await archiveStateMap();
	const rows: Array<Record<string, unknown>> = [];
	for (const [key, state] of states) {
		if (!state.archived) continue;
		const separator = key.indexOf(":");
		const source = key.slice(0, separator) as AdminReportSource;
		const id = key.slice(separator + 1);
		const report = await resolveReport(source, id);
		if (!report) continue;
		const doc = report.doc as AdminReportDoc;
		rows.push({
			_id: String(doc._id),
			source: report.source,
			report_id: String(doc.report_id ?? ""),
			serial: doc.serial ?? null,
			group_title: reportGroupTitle(report.source, doc),
			review_status: doc.review_status ?? "submitted",
			reason: state.reason ?? "",
			by: state.by ?? "—",
			at: state.at ?? "",
		});
	}
	rows.sort((a, b) =>
		new Date(String(b.at)).getTime() - new Date(String(a.at)).getTime()
	);
	return { reports: rows };
};
