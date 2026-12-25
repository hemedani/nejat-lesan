import { type ActFn, ObjectId } from "@deps";
import { type MyContext, throwError } from "@lib";
import { coreApp, equipment_damage } from "../../../../../mod.ts";
import {
	ADMIN_ACTIONS,
	ADMIN_ENTITY_TYPES,
	ADMIN_MESSAGES,
	LIST_TITLES,
	listItemError,
} from "../../../../shared/reviewAdminPolicy.ts";
import {
	adminListModel,
	isAdminListKey,
	LIST_ENTITY_PREFIX,
	readListItems,
	writeAdminLog,
} from "../store.ts";

export const adminSaveListItemFn: ActFn = async (body) => {
	const set = (body.details.set ?? {}) as Record<string, unknown>;
	const { user: actor }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;

	const list = String(set.list ?? "");
	if (!isAdminListKey(list)) return throwError(ADMIN_MESSAGES.listInvalid);
	if (list === "collision") {
		return throwError(ADMIN_MESSAGES.listCanonical);
	}

	const label = String(set.label ?? "").trim();
	const editingId = set._id ? String(set._id) : undefined;
	const items = await readListItems(list);
	const error = listItemError({ items, editingId, label });
	if (error) return throwError(error);

	const model = adminListModel(list) as typeof equipment_damage;
	const actorId = new ObjectId(String(actor._id));
	const now = new Date();
	let itemId = "";
	let before = "—";

	if (editingId) {
		const objectId = new ObjectId(editingId);
		const existing = await model.findOne({
			filters: { _id: objectId },
			projection: { _id: 1, name: 1 },
		}) as { _id?: ObjectId; name?: string } | null;
		if (!existing) return throwError(ADMIN_MESSAGES.listNotFound);
		before = String(existing.name ?? "—");
		await model.findOneAndUpdate({
			filter: { _id: objectId },
			update: { $set: { name: label, updatedAt: now } } as never,
			projection: { _id: 1 },
		});
		itemId = editingId;
	} else {
		const inserted = await model.insertOne({
			doc: { name: label, createdAt: now, updatedAt: now },
			relations: { registrer: { _ids: actorId } } as never,
			projection: { _id: 1 },
		}) as { _id?: ObjectId } | null;
		itemId = String(inserted?._id ?? "");
	}

	const title = LIST_TITLES[list] ?? list;
	await writeAdminLog({
		actorId,
		action: ADMIN_ACTIONS.list,
		entityType: ADMIN_ENTITY_TYPES.settings,
		entityId: `${LIST_ENTITY_PREFIX}${list}`,
		summary: `${title}: ${label}`,
		changes: [{ path: title, before, after: label }],
	});

	return { item: { _id: itemId, label } };
};
