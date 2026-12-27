import { type ActFn, ObjectId } from "@deps";
import { coreApp, organization } from "../../../mod.ts";
import { assertOrgInActorScope, type MyContext, throwError } from "@lib";
import { assertCityInProvince } from "../../shared/reportGeography.ts";

export const updateFn: ActFn = async (body) => {
	const {
		set: { _id, provinceId, cityId, headId, logoId, ...rest },
		get,
	} = body.details;

	const context = coreApp.contextFns.getContextModel() as MyContext;
	await assertOrgInActorScope(context.user, _id as string);

	const existing = await organization.findOne({
		filters: { _id: new ObjectId(_id as string) },
		projection: { _id: 1, "province._id": 1, "city._id": 1, "road._id": 1 },
	}) as {
		province?: { _id?: ObjectId };
		city?: { _id?: ObjectId };
		road?: { _id?: ObjectId };
	} | null;
	const existingProvince = existing?.province?._id?.toString() ?? null;
	const existingCity = existing?.city?._id?.toString() ?? null;

	if (cityId !== undefined) {
		if (cityId) {
			const targetProvince = (provinceId as string | undefined) ?? existingProvince;
			if (!targetProvince) {
				return throwError("ابتدا استان سازمان را انتخاب کنید");
			}
			await assertCityInProvince(cityId as string, targetProvince);
		}
	} else if (provinceId !== undefined && existingCity) {
		if (provinceId) {
			await assertCityInProvince(existingCity, provinceId as string);
		}
	}

	const updateObj: Record<string, any> = { updatedAt: new Date() };

	for (const [key, value] of Object.entries(rest)) {
		if (value !== undefined) updateObj[key] = value;
	}

	await organization.findOneAndUpdate({
		filter: { _id: new ObjectId(_id as string) },
		update: { $set: updateObj },
		projection: { _id: 1 },
	});

	// رابطه‌ی تکی: مقدار باید یک ObjectId تنها باشد، نه آرایه.
	// `handleSingleRelation` با `{_id: _ids}` فیلتر می‌کند، پس آرایه هرگز
	// نمی‌خواند و «can not find this relation» می‌دهد — یعنی `head` و `logo`
	// از هیچ کلاینتی قابل تعیین نبودند. راه‌حل: مقدارِ خالی یعنی «رابطه را
	// پاک کن» و در آن حالت کلید `head` اصلاً در `relations` نمی‌آید تا
	// `replace: true` تنها رابطه‌ی موجود را بردارد.
	for (const [rel, value] of [["head", headId], ["logo", logoId]] as const) {
		if (value === undefined) {
			continue;
		}
		await organization.addRelation({
			filters: { _id: new ObjectId(_id as string) },
			relations: value
				? { [rel]: { _ids: new ObjectId(value as string) } }
				: {},
			replace: true,
			projection: { _id: 1 },
		});
	}

	for (const [rel, value] of [["province", provinceId], ["city", cityId]] as const) {
		if (value === undefined) continue;
		await organization.addRelation({
			filters: { _id: new ObjectId(_id as string) },
			relations: value
				? { [rel]: { _ids: new ObjectId(value as string) } }
				: {},
			replace: true,
			projection: { _id: 1 },
		});
	}

	return await organization.findOne({
		filters: { _id: new ObjectId(_id as string) },
		projection: get,
	});
};
