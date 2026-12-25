import { type ActFn } from "@deps";
import { getAdminAuditEvents } from "../store.ts";

export const getAdminAuditFn: ActFn = async (body) => {
	const set = (body.details.set ?? {}) as Record<string, unknown>;
	const reportId = typeof set.reportId === "string" && set.reportId.trim()
		? set.reportId.trim()
		: undefined;
	const source = typeof set.source === "string" ? set.source : undefined;
	return {
		events: await getAdminAuditEvents({ reportId, source }),
	};
};
