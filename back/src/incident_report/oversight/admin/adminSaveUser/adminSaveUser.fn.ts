import { type ActFn, ObjectId } from "@deps";
import { type MyContext, throwError } from "@lib";
import { coreApp, user } from "../../../../../mod.ts";
import {
	ADMIN_ACTIONS,
	ADMIN_ENTITY_TYPES,
	ADMIN_MESSAGES,
	adminRoleLabel,
	isAdminRoleLevel,
	userFormError,
} from "../../../../shared/reviewAdminPolicy.ts";
import { readAdminUsers, writeAdminLog } from "../store.ts";

type UserRow = {
	_id?: ObjectId | string;
	first_name?: string;
	last_name?: string;
	level?: string;
	is_active?: boolean;
	personnel_code?: string;
};

const userLabel = (row: UserRow): string => {
	const name = `${row.first_name ?? ""} ${row.last_name ?? ""}`.trim();
	return `${name || "—"} · ${adminRoleLabel(row.level)} · ${
		row.is_active !== false ? "فعال" : "غیرفعال"
	}`;
};

export const adminSaveUserFn: ActFn = async (body) => {
	const set = (body.details.set ?? {}) as Record<string, unknown>;
	const { user: actor }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;

	const targetId = new ObjectId(String(set._id));
	const existing = await user.findOne({
		filters: { _id: targetId },
		projection: {
			_id: 1,
			first_name: 1,
			last_name: 1,
			level: 1,
			is_active: 1,
		},
	}) as UserRow | null;
	if (!existing) return throwError(ADMIN_MESSAGES.userNotFound);
	if (!isAdminRoleLevel(existing.level)) {
		return throwError(ADMIN_MESSAGES.userOutOfScope);
	}

	const managed = await readAdminUsers();
	const next = {
		first_name: String(set.first_name ?? "").trim(),
		last_name: String(set.last_name ?? "").trim(),
		level: String(set.level ?? ""),
		is_active: set.is_active !== false,
	};
	const error = userFormError({
		users: managed,
		editingId: String(targetId),
		next,
	});
	if (error) return throwError(error);

	const updated = await user.findOneAndUpdate({
		filter: { _id: targetId },
		update: { $set: { ...next, updatedAt: new Date() } },
		projection: {
			_id: 1,
			first_name: 1,
			last_name: 1,
			level: 1,
			is_active: 1,
			personnel_code: 1,
		},
	}) as UserRow | null;

	const result = {
		_id: String(updated?._id ?? targetId),
		first_name: String(updated?.first_name ?? next.first_name),
		last_name: String(updated?.last_name ?? next.last_name),
		level: String(updated?.level ?? next.level),
		is_active: updated?.is_active !== false,
		...(updated?.personnel_code
			? { personnel_code: String(updated.personnel_code) }
			: {}),
	};

	await writeAdminLog({
		actorId: actor._id,
		action: ADMIN_ACTIONS.user,
		entityType: ADMIN_ENTITY_TYPES.user,
		entityId: String(targetId),
		summary: userLabel(result),
		changes: [{
			path: "کاربر",
			before: userLabel(existing),
			after: userLabel(result),
		}],
	});

	return { user: result };
};
