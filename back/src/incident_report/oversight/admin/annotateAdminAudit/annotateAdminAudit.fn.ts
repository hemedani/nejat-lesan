import { type ActFn } from "@deps";
import { type MyContext, throwError } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import {
	ADMIN_ACTIONS,
	ADMIN_MESSAGES,
} from "../../../../shared/reviewAdminPolicy.ts";
import {
	latestAnnotationFor,
	resolveAnnotationTarget,
	writeAdminLog,
} from "../store.ts";

const ANNOTATION_PATH = "یادداشت ممیزی";

export const annotateAdminAuditFn: ActFn = async (body) => {
	const set = (body.details.set ?? {}) as Record<string, unknown>;
	const { user: actor }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;

	const eventId = String(set.eventId ?? "").trim();
	const note = String(set.note ?? "").trim();
	if (!note) return throwError(ADMIN_MESSAGES.noteRequired);
	if (!eventId) return throwError(ADMIN_MESSAGES.eventNotFound);

	const previous = await latestAnnotationFor(eventId);
	const target = await resolveAnnotationTarget(eventId, {
		reportId: typeof set.reportId === "string" ? set.reportId : undefined,
		source: typeof set.source === "string" ? set.source : undefined,
		targetAction: typeof set.targetAction === "string"
			? set.targetAction
			: undefined,
	});

	await writeAdminLog({
		actorId: actor._id,
		action: ADMIN_ACTIONS.annotation,
		entityType: target.entityType,
		entityId: target.entityId,
		summary: target.action || "—",
		changes: [{
			path: ANNOTATION_PATH,
			before: previous?.note ?? "—",
			after: note,
			targetId: eventId,
		}],
	});

	return { ok: true };
};
