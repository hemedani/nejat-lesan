import { type ActFn } from "@deps";
import { type MyContext } from "@lib";
import {
	air_status,
	collision_type,
	coreApp,
	croquis_type,
	damage_severity,
	driver_status,
	equipment_damage,
	incident_severity,
	injury_status,
	light_status,
	person_role,
	position,
	road_defect,
	road_situation,
	road_surface_condition,
	shoulder_status,
	type as accident_type,
	vehicle_final_status,
	vehicle_type,
	ware,
} from "../../../mod.ts";

/**
 * Stamped on every row this seed inserts, and read back by
 * `user.cleanupDemoSeed` to decide what it is allowed to delete.
 *
 * The seed skips a name that already exists, so a row it skipped carries no
 * marker and must survive a cleanup even though it shares a seeded name. The
 * marker is therefore the only thing that distinguishes "ours" from
 * "pre-existing but same-named" — a name-based cleanup would destroy the
 * latter. Exported because the cleanup act and its tests both need the exact
 * same value; two copies of the literal would drift.
 */
export const SEED_SHARED_MARKER = "seedShared";

export const seedSharedFn: ActFn = async (body) => {
	const { user }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;

	const seeds: Record<string, { model: any; values: string[] }> = {
		type: {
			model: accident_type,
			values: ["خسارتی", "جرحی", "فوتی"],
		},
		collision_type: {
			model: collision_type,
			values: [
				"برخورد وسیله نقلیه با یک وسیله نقلیه",
				"واژگونی و سقوط",
				"خروج از جاده",
				"برخورد وسیله نقلیه با شیء ثابت",
				"ایجاد حریق",
				"برخورد وسیله نقلیه با حیوان",
				"چندبرخوردی",
				"برخورد وسیله نقلیه با چند وسیله نقلیه",
				"برخورد با وسیله پارک‌شده",
				"برخورد وسیله نقلیه با موتورسیکلت",
				"برخورد وسیله نقلیه با عابر",
				"برخورد موتورسیکلت با دوچرخه",
				"پرتاب سرنشین",
				"برخورد موتورسیکلت با موتورسیکلت",
				"برخورد وسیله نقلیه با دوچرخه",
				"برخورد دوچرخه با عابر",
				"برخورد موتورسیکلت با عابر",
				"سقوط عابر",
				"برخورد با سوارکار / سوارکاران",
				"نامشخص",
			],
		},
		shoulder_status: {
			model: shoulder_status,
			values: ["شانه دارد", "بدون شانه", "نامشخص"],
		},
		vehicle_type: {
			model: vehicle_type,
			values: [
				"سواری",
				"وانت",
				"کامیون",
				"کشنده",
				"اتوبوس",
				"مینی‌بوس",
				"موتورسیکلت",
				"ماشین‌آلات راه‌سازی",
				"امدادی",
				"سایر",
			],
		},
		croquis_type: {
			model: croquis_type,
			values: ["کروکی سازشی سری ۱۲", "کروکی غیرسازشی سری ۲۲"],
		},
		vehicle_final_status: {
			model: vehicle_final_status,
			values: [
				"متوقف در مسیر",
				"متوقف در شانه",
				"واژگون",
				"خارج شده از راه",
				"سقوط کرده",
				"دچار حریق",
				"منتقل شده با جرثقیل",
			],
		},
		driver_status: {
			model: driver_status,
			values: [
				"حاضر",
				"مصدوم",
				"منتقل شده",
				"فوت شده",
				"متواری",
				"نامشخص",
			],
		},
		injury_status: {
			model: injury_status,
			values: [
				"بدون آسیب",
				"آسیب جزئی",
				"آسیب جدی",
				"وضعیت بحرانی",
				"فوت در محل",
				"فوت پس از انتقال",
				"نامشخص",
			],
		},
		person_role: {
			model: person_role,
			values: [
				"راننده",
				"سرنشین",
				"عابر پیاده",
				"موتورسوار",
				"دوچرخه‌سوار",
				"مأمور/نیروی امدادی",
			],
		},
		damage_severity: {
			model: damage_severity,
			values: ["جزئی", "متوسط", "شدید", "تخریب کامل"],
		},
		incident_severity: {
			model: incident_severity,
			values: ["کم", "متوسط", "زیاد", "بحرانی"],
		},
		// `air_status` and `light_status` are in `seedSharedReferenceModels()` — the
		// cleanup's own list — and the cleanup test asserts the two lists agree and
		// that the seed actually stamps these tables. They were missing here, so a
		// cleanup could never have removed them and the "stamped rows are gone"
		// assertion had nothing to find.
		air_status: {
			model: air_status,
			values: [
				"آفتابی",
				"ابری",
				"بارانی",
				"برفی",
				"مه‌آلود",
				"گرد و غبار",
				"طوفانی",
			],
		},
		light_status: {
			model: light_status,
			values: ["روز", "شب", "طلوع", "غروب", "نیمه‌روشن"],
		},
		position: {
			model: position,
			values: ["خط ۱", "خط ۲", "شانه راست", "شانه چپ"],
		},
		road_situation: {
			model: road_situation,
			values: [
				"قوس افقی",
				"شیب/فراز",
				"قوس قائم",
				"محدوده عوارضی",
				"محل عملیات راه‌سازی",
				"شانه راه",
			],
		},
		road_surface_condition: {
			model: road_surface_condition,
			values: ["مرطوب", "خیس", "آبگرفته"],
		},
		road_defect: {
			model: road_defect,
			values: [
				"نقص گاردریل",
				"آبگرفتگی",
				"محدودیت دید",
				"روسازی",
				"خط‌کشی",
				"تابلو",
				"روشنایی",
				"حفاظ/گاردریل",
				"مانع حریم",
				"سایر",
			],
		},
		equipment_damage: {
			model: equipment_damage,
			values: [
				"نیوجرسی",
				"پایه تابلو",
				"پایه روشنایی",
				"چراغ روشنایی",
				"فنس",
				"دوربین",
				"تجهیزات عوارضی",
				"پل/آبرو",
			],
		},
	};

	const added: Record<string, number> = {};
	let totalAdded = 0;

	for (const [modelName, { model, values }] of Object.entries(seeds)) {
		let addedCount = 0;

		for (const value of values) {
			const name = value.trim();
			if (!name) continue;

			const existing = await model.findOne({
				filters: {
					name: {
						$regex: new RegExp(
							`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
							"i",
						),
					},
				},
				projection: { _id: 1 },
			});

			if (existing) continue;

			await model.insertOne({
				doc: {
					name,
					// Marks the row as ours, so `cleanupDemoSeed` may delete it.
					seed: SEED_SHARED_MARKER,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
				relations: {
					registrer: { _ids: user._id },
				},
				projection: { _id: 1 },
			});

			addedCount++;
		}

		if (addedCount > 0) {
			added[modelName] = addedCount;
			totalAdded += addedCount;
		}
	}

	// --- Starter ware catalog (flat) ---
	// D9: no hierarchy models; ware_type is a plain tag. Idempotent by exact name.
	const wareSeeds: Array<{ name: string; ware_type: string }> = [
		{ name: "نیوجرسی بتنی", ware_type: "تجهیزات ایمنی" },
		{ name: "گاردریل فلزی", ware_type: "تجهیزات ایمنی" },
		{ name: "تابلوی راهنمایی", ware_type: "علائم و تابلو" },
		{ name: "چراغ روشنایی LED", ware_type: "روشنایی" },
		{ name: "کت شبرنگ", ware_type: "پوشاک و تجهیزات فردی" },
		{ name: "دستکش ایمنی", ware_type: "پوشاک و تجهیزات فردی" },
		{ name: "مخروط ترافیکی", ware_type: "تجهیزات ایمنی" },
		{ name: "نوار خطر", ware_type: "اقلام راهداری" },
	];
	let wareAdded = 0;
	for (const w of wareSeeds) {
		const existing = await ware.findOne({
			filters: {
				name: {
					$regex: new RegExp(
						`^${w.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
						"i",
					),
				},
			},
			projection: { _id: 1 },
		});
		if (existing) continue;
		await ware.insertOne({
			doc: {
				name: w.name,
				ware_type: w.ware_type,
				seed: SEED_SHARED_MARKER,
				createdAt: new Date(),
				updatedAt: new Date(),
			},
			relations: {
				registrer: { _ids: user._id },
			},
			projection: { _id: 1 },
		});
		wareAdded++;
	}
	if (wareAdded > 0) {
		added["ware"] = wareAdded;
		totalAdded += wareAdded;
	}

	return {
		added,
		totalAdded,
	};
};
