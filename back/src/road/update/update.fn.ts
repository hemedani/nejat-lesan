import { type ActFn, type Infer, object, ObjectId } from "@deps";
import { road } from "../../../mod.ts";
import { road_pure } from "@model";
import { assertLanesExist, deriveTotalLength } from "../roadSetStruct.ts";
import { assertCityInProvince } from "../../shared/reportGeography.ts";
import { throwError } from "@lib";

/**
 * `road.update` — همه‌ی فیلدهای pure، و رابطه‌ی `province` جدا.
 *
 * دو نکته که این فایل قبلاً نداشت و حالا دارد:
 *
 * 1. **پاک‌کردن با رشته‌ی خالی کار می‌کند.** نسخه‌ی قبل `name && (...)` بود، پس
 *    تغییر نام به "" بی‌سروصدا نادیده گرفته می‌شد. شرطِ `!== undefined` فرقِ
 *    «نفرستاده» و «فرستاده شده و خالی است» را نگه می‌دارد — دقیقاً همان چیزی که
 *    `organization/update.fn.ts` هم می‌کند.
 *
 * 2. **هیچ رابطه‌ای از `$set` رد نمی‌شود.** `province` از راه `addRelation` می‌رود
 *    (با `relatedRelations.roads` تا برعکسش هم به‌روز شود)، چون رابطه هیچ‌وقت با
 *    `findOneAndUpdate` نوشته نمی‌شود.
 */
export const updateFn: ActFn = async (body) => {
	const {
		set: { _id, provinceId, cityId, lanes, ...rest },
		get,
	} = body.details;

	if (lanes) {
		await assertLanesExist(
			lanes as unknown as { _id: string; name: string }[],
		);
	}

	const existing = await road.findOne({
		filters: { _id: new ObjectId(_id as string) },
		projection: { _id: 1, "province._id": 1, "city._id": 1 },
	}) as {
		province?: { _id?: ObjectId };
		city?: { _id?: ObjectId };
	} | null;
	const existingProvince = existing?.province?._id?.toString() ?? null;
	const existingCity = existing?.city?._id?.toString() ?? null;

	if (cityId !== undefined) {
		if (cityId) {
			const targetProvince = (provinceId as string | undefined) ?? existingProvince;
			if (!targetProvince) {
				return throwError("ابتدا استان راه را انتخاب کنید");
			}
			await assertCityInProvince(cityId as string, targetProvince);
		}
	} else if (provinceId !== undefined && existingCity) {
		if (provinceId) {
			const cityRecord = await assertCityInProvince(
				existingCity,
				provinceId as string,
			);
			void cityRecord;
		}
	}

	const pureStruct = object(road_pure);
	const updateObj: Partial<Infer<typeof pureStruct>> = {
		updatedAt: new Date(),
	};

	for (const [key, value] of Object.entries(rest)) {
		if (value !== undefined) {
			(updateObj as Record<string, unknown>)[key] = value;
		}
	}

	// `lanes` بیرون از حلقه است چون باید جداگانه مدیریت شود: آرایه‌ی خالی یعنی
	// «خطوط را پاک کن»، که با شرطِ `!== undefined` گم می‌شود اگر صرفاً از حلقه
	// رد شود.
	if (lanes !== undefined) {
		updateObj.lanes = lanes as never;
	}

	// `area` در `rest` هست؛ اگر آمده باشد طول دوباره حساب می‌شود تا مقدارِ
	// ذخیره‌شده با خطی که رویش snap می‌شود یکی بماند.
	if (rest.area) {
		updateObj.total_length_meters = deriveTotalLength(rest.area as never);
	}

	await road.findOneAndUpdate({
		filter: { _id: new ObjectId(_id as string) },
		update: { $set: updateObj },
		projection: { _id: 1 },
	});

	if (provinceId !== undefined) {
		// رابطه‌ی تکی: مقدار باید یک ObjectId تنها باشد، نه آرایه.
		// `handleSingleRelation` با `{_id: _ids}` فیلتر می‌کند و آرایه هرگز
		// نمی‌خواند و «can not find this relation» می‌دهد.
		//
		// مقدارِ خالی یعنی «رابطه را پاک کن»: در آن حالت کلید `province` اصلاً
		// در `relations` نمی‌آید تا `replace: true` تنها رابطه‌ی موجود را بردارد.
		await road.addRelation({
			filters: { _id: new ObjectId(_id as string) },
			relations: provinceId
				? {
					province: {
						_ids: new ObjectId(provinceId as string),
						relatedRelations: { roads: true },
					},
				}
				: {},
			// رابطه‌ی تکیِ پرشده بدون `replace` خطا می‌دهد.
			replace: true,
			projection: { _id: 1 },
		});
	}

	if (cityId !== undefined) {
		await road.addRelation({
			filters: { _id: new ObjectId(_id as string) },
			relations: cityId
				? { city: { _ids: new ObjectId(cityId as string) } }
				: {},
			replace: true,
			projection: { _id: 1 },
		});
	}

	return await road.findOne({
		filters: { _id: new ObjectId(_id as string) },
		projection: get,
	});
};
