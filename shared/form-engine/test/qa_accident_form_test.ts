import {
	assert,
	assertEquals,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import { applyCascades } from "../src/cascade.ts";
import { evalRule, visiblePages } from "../src/index.ts";
import type {
	AnswerTree,
	ContentNode,
	FieldNode,
	OptionItem,
	RepeatableNode,
} from "../src/types.ts";
import { qaAccidentFormDefinition } from "../src/qa-accident-form.ts";
import { EQUIPMENT_TYPES } from "../src/equipment-catalog.ts";
import { validateForm } from "../src/validate.ts";

const definition = qaAccidentFormDefinition;

const nodeOf = (key: string): ContentNode | undefined => {
	const visit = (nodes: ContentNode[]): ContentNode | undefined => {
		for (const node of nodes) {
			if (node.key === key) return node;
			if (node.kind !== "field") {
				const found = visit(node.children);
				if (found) return found;
			}
		}
		return undefined;
	};
	for (const page of definition.pages) {
		for (const section of page.sections ?? []) {
			const found = visit(section.nodes ?? []);
			if (found) return found;
		}
	}
	return undefined;
};

const fieldOf = (key: string): FieldNode => {
	const node = nodeOf(key);
	if (!node || node.kind !== "field") throw new Error(`field ${key} missing`);
	return node;
};

const repeatableOf = (key: string): RepeatableNode => {
	const node = nodeOf(key);
	if (!node || node.kind !== "repeatable") {
		throw new Error(`repeatable ${key} missing`);
	}
	return node;
};

const optionsOf = (key: string): OptionItem[] => {
	const source = fieldOf(key).options;
	if (!source || source.kind !== "literal") {
		throw new Error(`literal options for ${key} missing`);
	}
	return source.items;
};

const pairsOf = (key: string): Array<[string, string]> =>
	optionsOf(key).map((item) => [item.value, item.label]);

const PEDESTRIAN_COLLISIONS = [
	"vehicle_pedestrian",
	"bicycle_pedestrian",
	"motorcycle_pedestrian",
	"pedestrian_fall",
];

const ALL_COLLISIONS = [
	"vehicle_vehicle",
	"rollover",
	"off_road",
	"vehicle_fixed_object",
	"fire",
	"vehicle_animal",
	"multiple",
	"vehicle_multiple",
	"vehicle_parked",
	"vehicle_motorcycle",
	"vehicle_pedestrian",
	"motorcycle_bicycle",
	"occupant_ejected",
	"motorcycle_motorcycle",
	"vehicle_bicycle",
	"bicycle_pedestrian",
	"motorcycle_pedestrian",
	"pedestrian_fall",
	"rider",
	"unknown",
];

Deno.test("qa accident — page keys, order, titles, and review/ui hints", () => {
	assertEquals(
		definition.pages.map((page) => page.key),
		[
			"location",
			"basics",
			"accidentDetails",
			"environment",
			"vehiclesPage",
			"people",
			"facilityDamage",
			"review",
		],
	);
	assertEquals(definition.pages.map((page) => page.order), [
		1,
		2,
		3,
		4,
		5,
		6,
		7,
		8,
	]);
	assertEquals(
		definition.pages.map((page) => page.title),
		[
			"موقعیت",
			"اطلاعات پایه",
			"مشخصات تصادف",
			"شرایط محیطی",
			"وسایل نقلیه",
			"عابران پیاده درگیر",
			"آسیب به تجهیزات راه",
			"بازبینی و ثبت نهایی",
		],
	);
	assertEquals(definition.pages.at(-1)?.ui, "review");
});

Deno.test("qa accident — exact option values, labels, and order", () => {
	assertEquals(pairsOf("direction"), [
		["outbound", "اهواز به بندر امام"],
		["inbound", "بندر امام به اهواز"],
		["mahshahr_to_bandar_imam", "ماهشهر به بندر امام"],
		["bandar_imam_to_mahshahr", "بندر امام به ماهشهر"],
	]);
	assertEquals(pairsOf("lane"), [
		["right_shoulder", "شانه راست"],
		["lane_1", "خط ۱"],
		["lane_2", "خط ۲"],
		["median_shoulder", "شانه چپ / میانی"],
	]);
	assertEquals(pairsOf("severity"), [
		["property", "خسارتی"],
		["injury", "جرحی"],
		["fatal", "فوتی در صحنه"],
	]);
	assertEquals(pairsOf("collision"), [
		["vehicle_vehicle", "برخورد وسیله نقلیه با یک وسیله نقلیه"],
		["rollover", "واژگونی و سقوط"],
		["off_road", "خروج از جاده"],
		["vehicle_fixed_object", "برخورد وسیله نقلیه با شیء ثابت"],
		["fire", "ایجاد حریق"],
		["vehicle_animal", "برخورد وسیله نقلیه با حیوان"],
		["multiple", "چندبرخوردی"],
		["vehicle_multiple", "برخورد وسیله نقلیه با چند وسیله نقلیه"],
		["vehicle_parked", "برخورد با وسیله پارک‌شده"],
		["vehicle_motorcycle", "برخورد وسیله نقلیه با موتورسیکلت"],
		["vehicle_pedestrian", "برخورد وسیله نقلیه با عابر"],
		["motorcycle_bicycle", "برخورد موتورسیکلت با دوچرخه"],
		["occupant_ejected", "پرتاب سرنشین"],
		["motorcycle_motorcycle", "برخورد موتورسیکلت با موتورسیکلت"],
		["vehicle_bicycle", "برخورد وسیله نقلیه با دوچرخه"],
		["bicycle_pedestrian", "برخورد دوچرخه با عابر"],
		["motorcycle_pedestrian", "برخورد موتورسیکلت با عابر"],
		["pedestrian_fall", "سقوط عابر"],
		["rider", "برخورد با سوارکار / سوارکاران"],
		["unknown", "نامشخص"],
	]);
	assertEquals(pairsOf("lighting"), [
		["day", "روز"],
		["dawn", "طلوع"],
		["dusk", "غروب"],
		["lit_night", "شب با روشنایی"],
		["unlit_night", "شب بدون روشنایی"],
	]);
	assertEquals(pairsOf("weather"), [
		["clear", "صاف"],
		["cloudy", "ابری"],
		["rain", "بارانی"],
		["snow", "برفی"],
		["fog", "مه‌آلود"],
		["dust", "غبارآلود"],
		["wind", "باد شدید"],
		["sandstorm", "طوفان شن"],
	]);
	assertEquals(pairsOf("vehicleType"), [
		["car", "سواری"],
		["pickup", "وانت بار"],
		["motorcycle", "موتورسیکلت"],
		["minibus", "مینی‌بوس"],
		["bus", "اتوبوس"],
		["light_truck", "کامیونت"],
		["truck", "کامیون"],
		["trailer", "تریلی"],
		["hazmat_tanker", "تانکر حمل مواد خطرناک"],
		["fire_engine", "خودروی آتش‌نشانی"],
		["other", "سایر"],
	]);
	assertEquals(pairsOf("plateType"), [
		["national", "ملی"],
		["motorcycle", "موتورسیکلت"],
		["free_zone_permanent", "منطقه آزاد دائمی"],
		["free_zone_temporary", "منطقه آزاد موقت"],
		["temporary_special", "گذر موقت / خاص"],
		["unavailable", "فاقد پلاک / نامشخص"],
	]);
	assertEquals(pairsOf("cargo"), [
		["none", "بدون بار"],
		["fuel", "مواد سوختی"],
		["farm", "محصولات کشاورزی"],
		["building", "مصالح ساختمانی"],
		["hazardous", "مواد خطرناک"],
		["other", "سایر"],
	]);
	assertEquals(pairsOf("mobility"), [
		["moving", "قابل حرکت"],
		["tow", "نیاز به یدک‌کش"],
		["crane", "نیاز به جرثقیل"],
	]);
	assertEquals(pairsOf("driver_presence"), [
		["present", "در صحنه حضور دارد"],
		["fled", "متواری شده است"],
		["fatal", "در صحنه فوت شده"],
		["hospital", "به بیمارستان منتقل شده"],
	]);
	assertEquals(pairsOf("passenger_health"), [
		["healthy", "سالم"],
		["injured", "مصدوم"],
		["fatal", "فوتی در صحنه"],
		["unknown", "نامشخص"],
	]);
	assertEquals(pairsOf("pedestrian_health"), pairsOf("passenger_health"));
	assertEquals(pairsOf("passenger_gender"), [
		["male", "مرد"],
		["female", "زن"],
		["unknown", "نامشخص"],
	]);
	assertEquals(pairsOf("driver_gender"), pairsOf("passenger_gender"));
	assertEquals(pairsOf("pedestrian_gender"), pairsOf("passenger_gender"));
	assertEquals(pairsOf("hasDamage"), [["yes", "بله"], ["no", "خیر"]]);
});

Deno.test("qa accident — plate layouts follow the six spec types", () => {
	const plate = fieldOf("plate");
	assertEquals(fieldOf("plateType").clearOnChange, ["plate"]);
	const variants = plate.plateVariants ?? [];
	assertEquals(
		variants.map((variant) => variant.parts.map((part) => part.label)),
		[
			["دو رقم", "حرف", "سه رقم", "ایران"],
			["سه رقم ردیف بالا", "پنج رقم ردیف پایین"],
			["شماره اصلی پنج‌رقمی", "کد سمت راست دو رقمی"],
			[
				"شماره اصلی، پنج رقم",
				"کد بالای سمت راست، دو رقم",
				"کد پایین سمت راست، چهار رقم",
			],
			[
				"شماره اول، دو رقم",
				"شماره دوم، سه رقم",
				"کد بالای سمت راست، دو رقم",
				"بخش اول کد پایین، دو رقم",
				"بخش دوم کد پایین، یک یا دو رقم",
			],
		],
	);
	const letter = variants[0].parts[1];
	assertEquals(letter.items?.map((item) => item.value), [
		"الف",
		"ب",
		"پ",
		"ت",
		"ث",
		"ج",
		"د",
		"ز",
		"ژ",
		"س",
		"ش",
		"ص",
		"ط",
		"ع",
		"ف",
		"ق",
		"ک",
		"گ",
		"ل",
		"م",
		"ن",
		"و",
		"ه",
		"ی",
		"D",
		"S",
	]);
});

Deno.test("qa accident — people page is visible only for pedestrian collisions", () => {
	assertEquals(
		optionsOf("collision").map((item) => item.value),
		ALL_COLLISIONS,
	);
	const visibleFor = (collision: string) =>
		visiblePages(definition, { collision }).some((page) =>
			page.key === "people"
		);
	for (const collision of ALL_COLLISIONS) {
		assertEquals(
			visibleFor(collision),
			PEDESTRIAN_COLLISIONS.includes(collision),
			`people visibility for ${collision}`,
		);
	}
	assertEquals(visibleFor(""), false);
});

Deno.test("qa accident — vehicle minimum is waived only for two collision types", () => {
	const vehicleErrors = (collision: string, vehicles: unknown[]) =>
		validateForm(definition, { collision, vehicles } as AnswerTree).errors
			.filter((issue) => issue.nodeKey === "vehicles");
	for (const collision of ["bicycle_pedestrian", "pedestrian_fall"]) {
		assertEquals(vehicleErrors(collision, []), []);
	}
	for (
		const collision of ALL_COLLISIONS.filter((id) =>
			!["bicycle_pedestrian", "pedestrian_fall"].includes(id)
		)
	) {
		const errors = vehicleErrors(collision, []);
		assertEquals(errors.length, 1, `vehicle minimum for ${collision}`);
		assertEquals(errors[0].message, "حداقل 1 مورد ثبت کنید.");
	}
});

Deno.test("qa accident — damage answer gates noise-free confirmation and cascade", () => {
	const hasDamage = fieldOf("hasDamage");
	assertEquals(hasDamage.requiredWhen, { op: "always" });
	assertEquals(hasDamage.confirmOnChange, {
		title: "تغییر پاسخ آسیب تجهیزات",
		message:
			"با انتخاب «خیر»، تمام کارت‌های خسارت و مستندات آن‌ها پاک می‌شوند.",
		confirmLabel: "تأیید و پاک کردن",
	});
	const conditional = hasDamage.clearOnChangeWhen ?? [];
	assert(
		conditional.some((entry) =>
			entry.paths.includes("damages") &&
			entry.when.op === "eq" &&
			entry.when.path === "hasDamage" &&
			entry.when.value === "no"
		),
	);
	const damages = repeatableOf("damages");
	assertEquals(damages.minItems, 1);
	assertEquals(damages.ui, "equipment_damage");
	assertEquals(
		visiblePages(definition, { hasDamage: "no", damages: [] }).some((
			page,
		) => page.key === "facilityDamage"),
		true,
	);
	const noErrors = validateForm(definition, { hasDamage: "no", damages: [] })
		.errors.filter((issue) => issue.nodeKey === "damages");
	assertEquals(noErrors, []);
	const yesErrors = validateForm(definition, {
		hasDamage: "yes",
		damages: [],
	})
		.errors.filter((issue) => issue.nodeKey === "damages");
	assertEquals(yesErrors.map((issue) => issue.message), [
		"حداقل 1 مورد ثبت کنید.",
	]);
	const cleared = applyCascades(
		definition,
		{ hasDamage: "yes", damages: [{ description: "x" }] },
		"hasDamage",
		"no",
	);
	assertEquals(cleared.damages, undefined);
	const kept = applyCascades(
		definition,
		{ hasDamage: "no", damages: [{ description: "x" }] },
		"hasDamage",
		"yes",
	);
	assertEquals(kept.damages, [{ description: "x" }]);
});

Deno.test("qa accident — equipment damage card uses the shared catalog and metadata", () => {
	const equipmentType = fieldOf("equipmentType");
	assertEquals(
		optionsOf("equipmentType").map((item) => item.value),
		EQUIPMENT_TYPES.map((type) => type.equipment_type_id),
	);
	assertEquals(equipmentType.confirmOnChange, {
		title: "تغییر نوع تجهیز",
		message:
			"با تغییر نوع، ردیف‌ها، توضیحات و مستندات همین کارت پاک می‌شوند.",
		confirmLabel: "تغییر نوع و پاک کردن",
	});
	assert(
		(equipmentType.clearOnChange ?? []).includes("components") &&
			(equipmentType.clearOnChange ?? []).includes("description") &&
			(equipmentType.clearOnChange ?? []).includes("photos"),
	);
	const components = repeatableOf("components");
	assertEquals(components.minItems, 1);
	const component = fieldOf("component");
	assertEquals(component.options, {
		kind: "catalog_components",
		typePath: "equipmentType",
	});
	assertEquals(component.requiredWhen, { op: "always" });
	assertEquals(pairsOf("action"), [["repair", "تعمیر"], [
		"replace",
		"تعویض",
	]]);
	assertEquals(
		fieldOf("quantity").validation?.message,
		"مقدار اعشاری مثبت وارد کنید.",
	);
	const customComponentIds = EQUIPMENT_TYPES.flatMap((type) =>
		type.components
			.filter((item) =>
				item.requires_custom_label || item.unit_id === null
			)
			.map((item) => item.component_id)
	);
	for (const key of ["customLabel", "customUnit"]) {
		const custom = fieldOf(key);
		assertEquals(custom.visibleWhen, {
			op: "in",
			path: "component",
			value: customComponentIds,
		});
		assertEquals(custom.requiredWhen, custom.visibleWhen);
	}
	assertEquals(fieldOf("description").requiredWhen, undefined);
	assertEquals(fieldOf("photos").requiredWhen, undefined);
});

Deno.test("qa accident — collision confirm and conditional pedestrian clear", () => {
	const collision = fieldOf("collision");
	assertEquals(collision.confirmOnChange, {
		title: "تغییر نوع برخورد",
		message:
			"با انتخاب این نوع برخورد، اطلاعات ثبت‌شده عابران پیاده و مستنداتشان حذف و مرحله عابران غیرفعال می‌شود.",
		confirmLabel: "تغییر و حذف اطلاعات",
	});
	const conditional = collision.clearOnChangeWhen ?? [];
	assertEquals(conditional.map((entry) => entry.paths), [["pedestrians"]]);
	const before: AnswerTree = {
		collision: "vehicle_pedestrian",
		pedestrians: [{ pedestrian_health: "injured" }],
	};
	const toPedestrian = applyCascades(
		definition,
		before,
		"collision",
		"bicycle_pedestrian",
	);
	assertEquals(toPedestrian.pedestrians, [{ pedestrian_health: "injured" }]);
	const toRollover = applyCascades(
		definition,
		before,
		"collision",
		"rollover",
	);
	assertEquals(toRollover.pedestrians, undefined);
	assertEquals(toRollover.collision, "rollover");
});

Deno.test("qa accident — driver documents confirm and clear files only for no", () => {
	const documents = fieldOf("driver_documents");
	assertEquals(documents.confirmOnChange, {
		title: "تغییر وضعیت مدارک",
		message: "پیوست‌های مدارک راننده از پرونده حذف شوند؟",
		confirmLabel: "تأیید و حذف",
	});
	assertEquals(documents.clearOnChangeWhen, [{
		paths: ["driver_document_photos"],
		when: { op: "eq", path: "driver_documents", value: "no" },
	}]);
	const photos = fieldOf("driver_document_photos");
	assertEquals(photos.visibleWhen, {
		op: "eq",
		path: "driver_documents",
		value: "yes",
	});
	assertEquals(photos.requiredWhen, photos.visibleWhen);
	assertEquals(
		photos.requiredMessage,
		"اگر مدارک در دسترس است، دست‌کم یک فایل اضافه کنید.",
	);
	const tree: AnswerTree = {
		vehicles: [{
			driver: [{
				driver_documents: "yes",
				driver_document_photos: ["file-1"],
			}],
		}],
	};
	const kept = applyCascades(
		definition,
		tree,
		"vehicles[0].driver[0].driver_documents",
		"no",
	);
	assertEquals(
		kept.vehicles,
		[{ driver: [{ driver_documents: "no" }] }],
	);
});

Deno.test("qa accident — cargo depends only on the five cargo vehicle types", () => {
	const cargo = fieldOf("cargo");
	const withCargo = [
		"pickup",
		"light_truck",
		"truck",
		"trailer",
		"hazmat_tanker",
	];
	for (
		const vehicleType of optionsOf("vehicleType").map((item) => item.value)
	) {
		assertEquals(
			evalRule(cargo.visibleWhen!, { vehicleType }),
			withCargo.includes(vehicleType),
			`cargo visibility for ${vehicleType}`,
		);
	}
	const vehicleType = fieldOf("vehicleType");
	const cargoClear = (vehicleType.clearOnChangeWhen ?? []).find((entry) =>
		entry.paths.includes("cargo")
	);
	assert(cargoClear);
	assertEquals(cargoClear.when, {
		op: "nin",
		path: "vehicleType",
		value: withCargo,
	});
});

Deno.test("qa accident — date/time start at now and location copy is exact", () => {
	assertEquals(fieldOf("date_of_accident").defaultSource, "now");
	assertEquals(fieldOf("time_of_accident").defaultSource, "now");
	assertEquals(
		fieldOf("incident_coords").requiredMessage,
		"محل واقعه را روی نقشه تعیین و تأیید کنید.",
	);
});

Deno.test("qa accident — cross-field warnings use exact prototype copy", () => {
	const warningsFor = (answers: AnswerTree) =>
		validateForm(definition, answers).warnings;

	const property = warningsFor({
		severity: "property",
		vehicles: [{ passengers: [{ passenger_health: "injured" }] }],
	});
	assert(
		property.some((issue) =>
			issue.message ===
				"شدت خسارتی است، اما برای افراد مصدومیت یا فوت ثبت شده است."
		),
	);
	const driverFatal = warningsFor({
		severity: "property",
		vehicles: [{ driver: [{ driver_presence: "fatal" }] }],
	});
	assert(
		driverFatal.some((issue) =>
			issue.message ===
				"شدت خسارتی است، اما برای افراد مصدومیت یا فوت ثبت شده است."
		),
	);
	assert(
		warningsFor({ severity: "injury" }).some((issue) =>
			issue.message === "شدت جرحی است، اما مصدومی ثبت نشده است."
		),
	);
	assert(
		warningsFor({
			severity: "injury",
			vehicles: [{ passengers: [{ passenger_health: "fatal" }] }],
		}).some((issue) =>
			issue.message === "شدت جرحی است، اما فوت در صحنه ثبت شده است."
		),
	);
	assert(
		warningsFor({ severity: "fatal" }).some((issue) =>
			issue.message === "شدت فوتی در صحنه است، اما فوتی ثبت نشده است."
		),
	);
	assert(
		warningsFor({
			severity: "fatal",
			pedestrians: [{ pedestrian_health: "fatal" }],
		}).every((issue) => !issue.message.startsWith("شدت فوتی")),
	);

	const oneVehicle = warningsFor({
		collision: "vehicle_vehicle",
		vehicles: [{}],
	});
	assert(
		oneVehicle.some((issue) =>
			issue.message ===
				"برای نوع برخورد انتخاب‌شده کمتر از دو وسیله ثبت شده است."
		),
	);
	const twoVehicles = warningsFor({
		collision: "vehicle_vehicle",
		vehicles: [{}, {}],
	});
	assert(
		twoVehicles.every((issue) =>
			issue.message !==
				"برای نوع برخورد انتخاب‌شده کمتر از دو وسیله ثبت شده است."
		),
	);
	const mismatched = warningsFor({
		collision: "rollover",
		pedestrians: [{ pedestrian_health: "healthy" }],
	});
	assert(
		mismatched.some((issue) =>
			issue.message ===
				"اطلاعات عابر پیاده با نوع برخورد انتخاب‌شده هم‌خوانی ندارد."
		),
	);
});

Deno.test("qa accident — legacy v2 literals fail option membership", () => {
	const result = validateForm(definition, {
		direction: "اهواز به بندر امام",
		severity: "خسارتی",
		collision: "نامشخص",
		hasDamage: "بله",
	});
	for (const path of ["direction", "severity", "collision", "hasDamage"]) {
		const issue = result.errors.find((candidate) =>
			candidate.path === path
		);
		assert(issue, `expected option error at ${path}`);
		assertEquals(issue.message, "گزینه انتخابی معتبر نیست.");
	}
});

Deno.test("qa accident — a complete report validates with no errors", () => {
	const result = validateForm(definition, {
		direction: "outbound",
		lane: "lane_1",
		incident_coords: { lat: 30.86, lng: 48.94 },
		date_of_accident: "2026-10-01",
		time_of_accident: "12:30",
		severity: "property",
		collision: "rollover",
		lighting: "day",
		weather: "clear",
		vehicles: [{
			vehicleType: "car",
			plateType: "national",
			plate: { prefix: "12", letter: "ب", serial: "345", iran: "67" },
			mobility: "moving",
			driver: [{
				driver_presence: "present",
				driver_documents: "no",
			}],
		}],
		hasDamage: "no",
	});
	assertEquals(result.errors, []);
});
