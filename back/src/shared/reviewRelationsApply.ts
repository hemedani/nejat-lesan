import { ObjectId } from "@deps";

type ReviewRelationModel = {
	findOne: (input: {
		filters: Record<string, unknown>;
		projection: Record<string, unknown>;
	}) => Promise<Record<string, unknown> | null>;
	addRelation: (input: Record<string, unknown>) => Promise<unknown>;
	removeRelation: (input: Record<string, unknown>) => Promise<unknown>;
};

export type RelationPayload = { _ids: ObjectId | ObjectId[] };

export const applyReviewRelations = async (
	model: ReviewRelationModel,
	id: ObjectId,
	relations: Record<string, RelationPayload>,
): Promise<void> => {
	for (const [relation, payload] of Object.entries(relations)) {
		const raw = payload._ids;
		if (!Array.isArray(raw)) {
			if (raw === null || raw === undefined) {
				await model.addRelation({
					filters: { _id: id },
					relations: {},
					replace: true,
					projection: { _id: 1 },
				});
			} else {
				await model.addRelation({
					filters: { _id: id },
					relations: { [relation]: { _ids: raw } },
					replace: true,
					projection: { _id: 1 },
				});
			}
			continue;
		}
		const nextIds = raw;
		const currentDoc = await model.findOne({
			filters: { _id: id },
			projection: { [relation]: { _id: 1 } },
		});
		const currentValue = currentDoc?.[relation];
		const currentIsArray = Array.isArray(currentValue);
		const currentIds: ObjectId[] = currentIsArray
			? (currentValue as Array<{ _id?: ObjectId }>)
				.map((row) => row?._id)
				.filter((value): value is ObjectId => Boolean(value))
			: (currentValue as { _id?: ObjectId } | undefined)?._id
			? [(currentValue as { _id: ObjectId })._id]
			: [];

		if (currentIds.length > 0) {
			await model.removeRelation({
				filters: { _id: id },
				relations: {
					[relation]: {
						_ids: currentIsArray ? currentIds : currentIds[0],
					},
				},
				projection: { _id: 1 },
			});
		}
		if (nextIds.length > 0) {
			await model.addRelation({
				filters: { _id: id },
				relations: { [relation]: { _ids: nextIds } },
				replace: true,
				projection: { _id: 1 },
			});
		}
	}
};
