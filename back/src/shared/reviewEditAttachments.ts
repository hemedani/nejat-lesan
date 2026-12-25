import { ObjectId } from "@deps";
import { file } from "../../mod.ts";
import { throwError } from "@lib";
import type { ReviewEditSource } from "./reviewEditPolicy.ts";

export const assertReviewAttachments = async ({
	currentIds,
	nextIds,
	actorId,
}: {
	source?: ReviewEditSource;
	currentIds: Iterable<string>;
	nextIds: string[];
	actorId: string;
}): Promise<void> => {
	const current = new Set(currentIds);
	const fresh = [...new Set(nextIds)].filter((id) => !current.has(id));
	if (fresh.length === 0) return;
	const rows = await file.find({
		filters: { _id: { $in: fresh.map((id) => new ObjectId(id)) } },
		projection: { _id: 1, uploader: { _id: 1 } },
	}).toArray() as Array<{ _id: ObjectId; uploader?: { _id?: ObjectId } }>;
	if (rows.length !== fresh.length) {
		return throwError("فایل انتخاب‌شده یافت نشد یا قابل پیوست نیست");
	}
	for (const row of rows) {
		if (String(row.uploader?._id ?? "") !== actorId) {
			return throwError("فایل انتخاب‌شده یافت نشد یا قابل پیوست نیست");
		}
	}
};
