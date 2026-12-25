import { type ActFn } from "@deps";
import { type MyContext, throwError } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import {
	ADMIN_ACTIONS,
	ADMIN_ENTITY_TYPES,
	ADMIN_MESSAGES,
	normalizeNumberingInput,
	numberingChanges,
} from "../../../../shared/reviewAdminPolicy.ts";
import { currentNumbering, writeAdminLog } from "../store.ts";

export const saveAdminNumberingFn: ActFn = async (body) => {
	const set = (body.details.set ?? {}) as Record<string, unknown>;
	const { user: actor }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;

	const parsed = normalizeNumberingInput(set);
	if (parsed.error || !parsed.numbering) {
		return throwError(parsed.error ?? ADMIN_MESSAGES.numberingPrefix);
	}

	const before = await currentNumbering();
	const after = parsed.numbering;
	const changes = numberingChanges(before, after);
	if (changes.length) {
		await writeAdminLog({
			actorId: actor._id,
			action: ADMIN_ACTIONS.numbering,
			entityType: ADMIN_ENTITY_TYPES.settings,
			entityId: "numbering",
			summary: "به‌روزرسانی قالب شماره‌گذاری",
			changes,
		});
	}
	return { numbering: after };
};
