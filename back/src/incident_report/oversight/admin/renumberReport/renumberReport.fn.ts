import { type ActFn } from "@deps";
import { type MyContext, throwError } from "@lib";
import { accident, coreApp, incident_report } from "../../../../../mod.ts";
import {
	ADMIN_ACTIONS,
	ADMIN_ENTITY_TYPES,
	ADMIN_MESSAGES,
	numberingChanges,
	renumberError,
	toAsciiDigits,
} from "../../../../shared/reviewAdminPolicy.ts";
import {
	currentNumbering,
	isReportArchived,
	RENUMBER_CHANGE_PATH,
	resolveReport,
	suggestNumberForReport,
	takenReportNumbers,
	writeAdminLog,
} from "../store.ts";

export const renumberReportFn: ActFn = async (body) => {
	const set = (body.details.set ?? {}) as Record<string, unknown>;
	const { user: actor }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;

	const report = await resolveReport(
		typeof set.source === "string" ? set.source : undefined,
		String(set._id ?? ""),
	);
	if (!report) return throwError(ADMIN_MESSAGES.reportNotFound);
	if (await isReportArchived(report.source, report.doc._id)) {
		return throwError(ADMIN_MESSAGES.archiveRenumber);
	}

	const current = String(report.doc.report_id ?? "");
	const next = toAsciiDigits(String(set.number ?? "").trim());
	const reason = String(set.reason ?? "").trim();
	const taken = await takenReportNumbers();
	const error = renumberError({ current, next, reason, taken });
	if (error) return throwError(error);

	const numbering = await currentNumbering();
	const suggestion = await suggestNumberForReport(
		report.source,
		report.doc,
		numbering,
	);

	const model = report.source === "accident" ? accident : incident_report;
	await model.findOneAndUpdate({
		filter: { _id: report.doc._id },
		update: { $set: { report_id: next, updatedAt: new Date() } } as never,
		projection: { _id: 1 },
	});

	await writeAdminLog({
		actorId: actor._id,
		action: ADMIN_ACTIONS.renumber,
		entityType: report.source,
		entityId: String(report.doc._id),
		summary: reason,
		changes: [{
			path: RENUMBER_CHANGE_PATH,
			before: current,
			after: next,
		}],
	});

	let nextNumbering = numbering;
	if (next === suggestion.proposal) {
		nextNumbering = { ...numbering, next: suggestion.sequence };
		const changes = numberingChanges(numbering, nextNumbering);
		if (changes.length) {
			await writeAdminLog({
				actorId: actor._id,
				action: ADMIN_ACTIONS.numbering,
				entityType: ADMIN_ENTITY_TYPES.settings,
				entityId: "numbering",
				summary: "به‌روزرسانی شماره ترتیبی پس از اصلاح شماره گزارش",
				changes,
			});
		}
	}

	return { number: next, numbering: nextNumbering };
};
