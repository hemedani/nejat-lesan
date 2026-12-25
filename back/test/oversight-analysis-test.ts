/**
 * Patrol review analysis — pure constants and canonical/alias mappings.
 *
 * The assertions below are pure: no database, no app boot. Later sections
 * cover the aggregation/model builders and the act.
 */

import "./patrol_ops_env.ts";
import {
	assert,
	assertEquals,
	assertThrows,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import moment from "npm:jalali-moment";
import {
	ANALYSIS_CARGO_TYPES,
	ANALYSIS_COLLISIONS,
	ANALYSIS_DAYS,
	ANALYSIS_KEYS,
	ANALYSIS_LIGHT,
	ANALYSIS_MONTHS,
	ANALYSIS_NIGHT_LIT,
	ANALYSIS_NIGHT_UNLIT,
	ANALYSIS_OFF_LIST,
	ANALYSIS_PERIODS,
	ANALYSIS_SEVERE,
	ANALYSIS_SEVERITY,
	ANALYSIS_TITLES,
	ANALYSIS_VEHICLE_TYPES,
	ANALYSIS_WEATHER,
	type AnalysisKey,
	canonicalCargo,
	canonicalCollision,
	canonicalLighting,
	canonicalSeverity,
	canonicalVehicle,
	canonicalWeather,
	CARGO_VEHICLE_TYPES,
	cargoFilterValues,
	collisionFilterValues,
	isTemporalAnalysis,
	labelKey,
	lightingFilterValues,
	severityFilterValues,
	TEMPORAL_ANALYSES,
	vehicleFilterValues,
	weatherFilterValues,
} from "../src/incident_report/oversight/analysis/analysisConstants.ts";
import {
	ANALYSIS_DATE_ERROR,
	ANALYSIS_FILTER_ERROR,
	ANALYSIS_HOLIDAY_ERROR,
	ANALYSIS_RANGE_ERROR,
	analysisBaseMatch,
	isIsoCivilDate,
	prepareAnalysisFilters,
} from "../src/incident_report/oversight/analysis/analysisFilters.ts";
import {
	analysisGroupStage,
	analysisMatch,
	baseBoundsPipeline,
	buildAnalysisPipeline,
	tehranCivilDate,
} from "../src/incident_report/oversight/analysis/analysisPipeline.ts";
import {
	buildAnalysisModel,
	buildAnalysisPeriods,
	formatAnalysisCount,
	formatAnalysisPercent,
	periodKeyForCivilDate,
} from "../src/incident_report/oversight/analysis/analysisModel.ts";
import { directionPattern } from "../src/incident_report/oversight/pipeline.ts";

const COLLISIONS = [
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
];

Deno.test("analysis constants list lengths and memberships", () => {
	assertEquals(COLLISIONS.length, 20);
	assertEquals(ANALYSIS_COLLISIONS.length, 20);
	assertEquals([...ANALYSIS_COLLISIONS], COLLISIONS);
	assertEquals(ANALYSIS_SEVERITY.length, 3);
	assertEquals([...ANALYSIS_SEVERITY], ["خسارتی", "جرحی", "فوتی در صحنه"]);
	assertEquals(ANALYSIS_SEVERE.length, 2);
	assertEquals([...ANALYSIS_SEVERE], ["جرحی", "فوتی در صحنه"]);
	assertEquals(ANALYSIS_LIGHT.length, 5);
	assertEquals(
		[...ANALYSIS_LIGHT],
		["روز", "طلوع", "غروب", "شب با روشنایی", "شب بدون روشنایی"],
	);
	assertEquals(ANALYSIS_WEATHER.length, 8);
	assertEquals(
		[...ANALYSIS_WEATHER],
		[
			"صاف",
			"ابری",
			"بارانی",
			"برفی",
			"مه‌آلود",
			"غبارآلود",
			"باد شدید",
			"طوفان شن",
		],
	);
	assertEquals(ANALYSIS_VEHICLE_TYPES.length, 11);
	assertEquals(
		[...ANALYSIS_VEHICLE_TYPES],
		[
			"سواری",
			"وانت بار",
			"موتورسیکلت",
			"مینی‌بوس",
			"اتوبوس",
			"کامیونت",
			"کامیون",
			"تریلی",
			"تانکر حمل مواد خطرناک",
			"خودروی آتش‌نشانی",
			"سایر",
		],
	);
	assertEquals(ANALYSIS_CARGO_TYPES.length, 6);
	assertEquals(
		[...ANALYSIS_CARGO_TYPES],
		[
			"بدون بار",
			"مواد سوختی",
			"محصولات کشاورزی",
			"مصالح ساختمانی",
			"مواد خطرناک",
			"سایر",
		],
	);
	assertEquals(CARGO_VEHICLE_TYPES.length, 5);
	assertEquals(
		[...CARGO_VEHICLE_TYPES],
		[
			"وانت بار",
			"کامیونت",
			"کامیون",
			"تریلی",
			"تانکر حمل مواد خطرناک",
		],
	);
	assertEquals(ANALYSIS_MONTHS.length, 12);
	assertEquals(
		[...ANALYSIS_MONTHS],
		[
			"فروردین",
			"اردیبهشت",
			"خرداد",
			"تیر",
			"مرداد",
			"شهریور",
			"مهر",
			"آبان",
			"آذر",
			"دی",
			"بهمن",
			"اسفند",
		],
	);
	assertEquals(ANALYSIS_DAYS.length, 7);
	assertEquals(
		[...ANALYSIS_DAYS],
		["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"],
	);
	assertEquals(ANALYSIS_KEYS.length, 8);
	assertEquals(
		[...ANALYSIS_KEYS],
		[
			"holiday",
			"hour",
			"collision",
			"severity",
			"count",
			"fatal",
			"night",
			"impact",
		],
	);
	assertEquals(ANALYSIS_PERIODS, ["month", "year"]);
	assertEquals(
		TEMPORAL_ANALYSES,
		["count", "fatal", "night", "impact"],
	);
	assertEquals(ANALYSIS_OFF_LIST, "ثبت نشده / خارج از فهرست");
	assertEquals(ANALYSIS_NIGHT_LIT, "شب با روشنایی");
	assertEquals(ANALYSIS_NIGHT_UNLIT, "شب بدون روشنایی");
	assertEquals(ANALYSIS_TITLES.holiday, "تحلیل ماهانه تعطیلات");
	assertEquals(ANALYSIS_TITLES.hour, "تحلیل ساعتی روز و هفته");
	assertEquals(ANALYSIS_TITLES.collision, "تحلیل انواع برخورد");
	assertEquals(ANALYSIS_TITLES.severity, "سهم شدت تصادف");
	assertEquals(ANALYSIS_TITLES.count, "شمار تصادفات");
	assertEquals(ANALYSIS_TITLES.fatal, "سهم تصادفات فوتی از شدید");
	assertEquals(ANALYSIS_TITLES.night, "تصادف در شب");
	assertEquals(ANALYSIS_TITLES.impact, "نحوه و نوع برخورد");
});

Deno.test("isTemporalAnalysis recognises temporal and overview keys", () => {
	for (const key of ["count", "fatal", "night", "impact"] as const) {
		assert(isTemporalAnalysis(key));
	}
	for (const key of ["holiday", "hour", "collision", "severity"] as const) {
		assert(!isTemporalAnalysis(key));
	}
});

Deno.test("labelKey normalises Persian letters, ZWNJ and whitespace", () => {
	assertEquals(labelKey("  سلام\u200c  دنیا  ي ك "), "سلام دنیا ی ک");
	assertEquals(labelKey("چند برخوردی"), "چند برخوردی");
});

Deno.test("canonical severity and lighting aliases", () => {
	assertEquals(canonicalSeverity("خسارتی"), "خسارتی");
	assertEquals(canonicalSeverity("جرحی"), "جرحی");
	assertEquals(canonicalSeverity("فوتی"), "فوتی در صحنه");
	assertEquals(canonicalSeverity("فوتی در صحنه"), "فوتی در صحنه");
	assertEquals(canonicalSeverity("نامشخص"), null);
	assertEquals(canonicalSeverity(""), null);
	assertEquals(canonicalSeverity(null), null);

	assertEquals(canonicalLighting("روز"), "روز");
	assertEquals(canonicalLighting("طلوع"), "طلوع");
	assertEquals(canonicalLighting("غروب"), "غروب");
	assertEquals(canonicalLighting("شب با نور کافی"), "شب با روشنایی");
	assertEquals(canonicalLighting("شب با روشنایی"), "شب با روشنایی");
	assertEquals(canonicalLighting("شب با نور ناکافی"), "شب بدون روشنایی");
	assertEquals(canonicalLighting("شب بدون روشنایی"), "شب بدون روشنایی");
	assertEquals(canonicalLighting("نامشخص"), null);
	assertEquals(canonicalLighting(""), null);
	assertEquals(canonicalLighting(null), null);
});

Deno.test("canonical weather, vehicle and cargo aliases", () => {
	assertEquals(canonicalWeather("صاف"), "صاف");
	assertEquals(canonicalWeather("ابری"), "ابری");
	assertEquals(canonicalWeather("بارانی"), "بارانی");
	assertEquals(canonicalWeather("برفی"), "برفی");
	assertEquals(canonicalWeather("مه الود"), "مه‌آلود");
	assertEquals(canonicalWeather("مه‌آلود"), "مه‌آلود");
	assertEquals(canonicalWeather("غبار الود"), "غبارآلود");
	assertEquals(canonicalWeather("غبارآلود"), "غبارآلود");
	assertEquals(canonicalWeather("باد شدید"), "باد شدید");
	assertEquals(canonicalWeather("طوفان شن"), "طوفان شن");
	assertEquals(canonicalWeather("تگرگ"), null);
	assertEquals(canonicalWeather("طوفانی"), null);
	assertEquals(canonicalWeather("نامشخص"), null);
	assertEquals(canonicalWeather(""), null);
	assertEquals(canonicalWeather(null), null);

	for (const value of ANALYSIS_VEHICLE_TYPES) {
		assertEquals(canonicalVehicle(value), value);
	}
	assertEquals(canonicalVehicle("وانت"), "وانت بار");
	assertEquals(canonicalVehicle("کشنده"), "تریلی");
	assertEquals(canonicalVehicle("موتور سیکلت"), "موتورسیکلت");
	assertEquals(canonicalVehicle("نامشخص"), null);
	assertEquals(canonicalVehicle(null), null);

	for (const value of ANALYSIS_CARGO_TYPES) {
		assertEquals(canonicalCargo(value), value);
	}
	assertEquals(canonicalCargo("مواد خطرناک"), "مواد خطرناک");
	assertEquals(canonicalCargo("نامشخص"), null);
	assertEquals(canonicalCargo(""), null);
	assertEquals(canonicalCargo(null), null);
});

Deno.test("canonical collision aliases", () => {
	for (const value of ANALYSIS_COLLISIONS) {
		assertEquals(canonicalCollision(value), value);
	}
	assertEquals(
		canonicalCollision("برخورد با وسیله پارک شده"),
		"برخورد با وسیله پارک‌شده",
	);
	assertEquals(
		canonicalCollision("برخورد وسیله نقلیه با شی ثابت"),
		"برخورد وسیله نقلیه با شیء ثابت",
	);
	assertEquals(canonicalCollision("چند برخوردی"), "چندبرخوردی");
	assertEquals(
		canonicalCollision("بر خورد موتورسیکلت با عابر"),
		"برخورد موتورسیکلت با عابر",
	);
	assertEquals(
		canonicalCollision("برخورد وسیله نقلیه با وسیله نقلیه پارک شده"),
		"برخورد با وسیله پارک‌شده",
	);
	assertEquals(
		canonicalCollision("برخورد با سوارکار /سوارکاران"),
		"برخورد با سوارکار / سوارکاران",
	);
	assertEquals(canonicalCollision("ناموجود"), null);
	assertEquals(canonicalCollision(""), null);
	assertEquals(canonicalCollision(null), null);
});

Deno.test("filter values expand canonical and aliases", () => {
	const collisionValues = collisionFilterValues("برخورد با وسیله پارک‌شده");
	assert(collisionValues.includes("برخورد با وسیله پارک‌شده"));
	assert(collisionValues.includes("برخورد با وسیله پارک شده"));
	assert(
		collisionValues.includes(
			"برخورد وسیله نقلیه با وسیله نقلیه پارک شده",
		),
	);
	assertEquals(collisionFilterValues("ناموجود"), []);

	const lightingValues = lightingFilterValues("شب با روشنایی");
	assert(lightingValues.includes("شب با روشنایی"));
	assert(lightingValues.includes("شب با نور کافی"));

	const vehicleValues = vehicleFilterValues("وانت بار");
	assert(vehicleValues.includes("وانت بار"));
	assert(vehicleValues.includes("وانت"));

	const severityValues = severityFilterValues("فوتی در صحنه");
	assert(severityValues.includes("فوتی"));
	assert(severityValues.includes("فوتی در صحنه"));

	const weatherValues = weatherFilterValues("مه‌آلود");
	assert(weatherValues.includes("مه‌آلود"));
	assert(weatherValues.includes("مه الود"));

	const cargoValues = cargoFilterValues("سایر");
	assertEquals(cargoValues, ["سایر"]);
	assertEquals(cargoFilterValues("نامشخص"), []);

	assertEquals(severityFilterValues("نامشخص"), []);
	assertEquals(lightingFilterValues("نامشخص"), []);
	assertEquals(weatherFilterValues("نامشخص"), []);
	assertEquals(vehicleFilterValues("نامشخص"), []);
});

Deno.test("isIsoCivilDate accepts only real YYYY-MM-DD dates", () => {
	assert(isIsoCivilDate("2026-11-19"));
	assert(!isIsoCivilDate("2026-02-30"));
	assert(!isIsoCivilDate("2026-11-19T00:00:00Z"));
	assert(!isIsoCivilDate("2026/11/19"));
	assert(!isIsoCivilDate(""));
	assert(!isIsoCivilDate(null));
});

Deno.test("prepareAnalysisFilters defaults and rejects bad values", () => {
	assertEquals(prepareAnalysisFilters({ analysis: "holiday" }), {
		analysis: "holiday",
		period: "month",
		impact: "all",
		holidays: [],
	});

	const invalidSets: Record<string, unknown>[] = [
		{ analysis: "unknown" },
		{ analysis: "holiday", period: "week" },
		{ analysis: "holiday", impact: "ناموجود" },
		{ analysis: "holiday", type: "other" },
		{ analysis: "holiday", status: "submitted" },
		{ analysis: "holiday", severity: "نامشخص" },
		{ analysis: "holiday", collision: "ناموجود" },
		{ analysis: "holiday", lighting: "نامشخص" },
		{ analysis: "holiday", weather: "تگرگ" },
		{ analysis: "holiday", vehicle: "نامشخص" },
		{ analysis: "holiday", cargo: "نامشخص" },
	];
	for (const set of invalidSets) {
		assertThrows(
			() => prepareAnalysisFilters(set),
			Error,
			ANALYSIS_FILTER_ERROR,
		);
	}
});

Deno.test("prepareAnalysisFilters validates dates and ranges", () => {
	assertThrows(
		() =>
			prepareAnalysisFilters({
				analysis: "holiday",
				dateFrom: "2026-13-01",
			}),
		Error,
		ANALYSIS_DATE_ERROR,
	);
	assertThrows(
		() =>
			prepareAnalysisFilters({
				analysis: "holiday",
				sendTo: "2026-11-19T00:00:00Z",
			}),
		Error,
		ANALYSIS_DATE_ERROR,
	);
	assertThrows(
		() =>
			prepareAnalysisFilters({
				analysis: "holiday",
				dateFrom: "2026-11-20",
				dateTo: "2026-11-19",
			}),
		Error,
		ANALYSIS_RANGE_ERROR,
	);
	assertThrows(
		() =>
			prepareAnalysisFilters({
				analysis: "holiday",
				sendFrom: "2026-11-20",
				sendTo: "2026-11-19",
			}),
		Error,
		ANALYSIS_RANGE_ERROR,
	);
	assertEquals(
		prepareAnalysisFilters({
			analysis: "holiday",
			dateFrom: "2026-11-19",
			dateTo: "2026-11-19",
		}).dateFrom,
		"2026-11-19",
	);
});

Deno.test("prepareAnalysisFilters dedupes holidays and rejects bad ones", () => {
	const prepared = prepareAnalysisFilters({
		analysis: "holiday",
		holidays: ["2026-11-19", "2026-11-19", "2026-11-20"],
	});
	assertEquals(prepared.holidays, ["2026-11-19", "2026-11-20"]);
	assertThrows(
		() =>
			prepareAnalysisFilters({
				analysis: "holiday",
				holidays: ["2026-11-31"],
			}),
		Error,
		ANALYSIS_HOLIDAY_ERROR,
	);
});

Deno.test("prepareAnalysisFilters canonicalises aliases and trims inputs", () => {
	const prepared = prepareAnalysisFilters({
		analysis: "holiday",
		severity: "فوتی",
		lighting: "شب با نور کافی",
		weather: "مه الود",
		vehicle: "وانت",
		collision: "برخورد با وسیله پارک شده",
		cargo: "مواد خطرناک",
		number: "  12345  ",
		type: "damage",
		status: "approved",
		impact: "خروج از جاده",
		period: "year",
		organizationId: "org-1",
	});
	assertEquals(prepared.severity, "فوتی در صحنه");
	assertEquals(prepared.lighting, "شب با روشنایی");
	assertEquals(prepared.weather, "مه‌آلود");
	assertEquals(prepared.vehicle, "وانت بار");
	assertEquals(prepared.collision, "برخورد با وسیله پارک‌شده");
	assertEquals(prepared.cargo, "مواد خطرناک");
	assertEquals(prepared.number, "12345");
	assertEquals(prepared.type, "damage");
	assertEquals(prepared.status, "approved");
	assertEquals(prepared.impact, "خروج از جاده");
	assertEquals(prepared.period, "year");
	assertEquals(prepared.organizationId, "org-1");

	const blankNumber = prepareAnalysisFilters({
		analysis: "holiday",
		number: "   ",
	});
	assert(!("number" in blankNumber));
});

Deno.test("prepareAnalysisFilters keeps valid officer ids and direction", () => {
	const officerId = "aaaaaaaaaaaaaaaaaaaaaaaa";
	const prepared = prepareAnalysisFilters({
		analysis: "holiday",
		officerIds: [officerId, officerId, "", "   "],
		travelDirection: "WEST",
	});
	assertEquals(prepared.officerIds, [officerId]);
	assertEquals(prepared.travelDirection, "WEST");

	const emptyOfficers = prepareAnalysisFilters({
		analysis: "holiday",
		officerIds: ["", "   "],
		travelDirection: "NORTH",
	});
	assert(!("officerIds" in emptyOfficers));
	assert(!("travelDirection" in emptyOfficers));
});

Deno.test("analysisBaseMatch always composes the population terms", () => {
	const scope = { "officer.level": "Patrol" };
	assertEquals(analysisBaseMatch(scope), {
		$and: [
			scope,
			{ review_status: { $in: ["approved", "completed"] } },
			{ date_of_accident: { $type: "date" } },
		],
	});
	assertEquals(analysisBaseMatch({}), {
		$and: [
			{ review_status: { $in: ["approved", "completed"] } },
			{ date_of_accident: { $type: "date" } },
		],
	});
});

Deno.test("tehranCivilDate uses the Tehran timezone", () => {
	assertEquals(tehranCivilDate(), {
		$dateToString: {
			format: "%Y-%m-%d",
			date: "$date_of_accident",
			timezone: "Asia/Tehran",
		},
	});
});

Deno.test("analysisGroupStage shapes each analysis", () => {
	const group = (analysis: AnalysisKey) =>
		analysisGroupStage(prepareAnalysisFilters({ analysis }));
	const date = tehranCivilDate();

	assertEquals(group("holiday"), {
		$group: { _id: date, n: { $sum: 1 } },
	});
	assertEquals(group("hour"), {
		$group: {
			_id: {
				day: {
					$dayOfWeek: {
						date: "$date_of_accident",
						timezone: "Asia/Tehran",
					},
				},
				hour: {
					$hour: {
						date: "$date_of_accident",
						timezone: "Asia/Tehran",
					},
				},
			},
			n: { $sum: 1 },
		},
	});
	assertEquals(group("collision"), {
		$group: { _id: "$collision_type.name", n: { $sum: 1 } },
	});
	assertEquals(group("severity"), {
		$group: { _id: "$type.name", n: { $sum: 1 } },
	});
	assertEquals(group("count"), {
		$group: { _id: date, n: { $sum: 1 } },
	});
	assertEquals(group("fatal"), {
		$group: {
			_id: { date, severity: "$type.name" },
			n: { $sum: 1 },
		},
	});
	assertEquals(group("night"), {
		$group: {
			_id: { date, light: "$light_status.name" },
			n: { $sum: 1 },
		},
	});
	assertEquals(group("impact"), {
		$group: {
			_id: { date, collision: "$collision_type.name" },
			n: { $sum: 1 },
		},
	});
});

Deno.test("dated groups use Tehran civil dates", () => {
	const date = tehranCivilDate();
	for (const analysis of ["holiday", "count", "fatal", "night", "impact"]) {
		const filters = prepareAnalysisFilters({ analysis });
		const stage = analysisGroupStage(filters);
		const json = JSON.stringify(stage);
		assert(json.includes('"$dateToString"'));
		assert(json.includes('"timezone":"Asia/Tehran"'));
		assert(json.includes('"%Y-%m-%d"'));
	}
	assertEquals(date.$dateToString.timezone, "Asia/Tehran");
});

Deno.test("buildAnalysisPipeline for holiday has match then group only", () => {
	const base = analysisBaseMatch({ "officer.level": "Patrol" });
	const filters = prepareAnalysisFilters({ analysis: "holiday" });
	const pipeline = buildAnalysisPipeline(filters, base);

	assertEquals(pipeline.length, 2);
	assertEquals(pipeline[0], { $match: analysisMatch(filters, base) });
	assertEquals(pipeline[1], analysisGroupStage(filters));

	const json = JSON.stringify(pipeline);
	assert(!json.includes("$unionWith"));
	assert(!json.includes("$lookup"));
});

Deno.test("number filter normalises before match and uses $regexMatch", () => {
	const base = analysisBaseMatch({});
	const filters = prepareAnalysisFilters({
		analysis: "holiday",
		number: "۱۲ ي",
	});
	const pipeline = buildAnalysisPipeline(filters, base);

	assert(pipeline[0].$addFields);
	assert("report_number_norm" in pipeline[0].$addFields);
	assert(pipeline[1].$match);
	assert(!("$addFields" in pipeline[1]));

	const match = pipeline[1].$match;
	const exprClause = (match.$and as any[]).find((clause) =>
		"$expr" in clause
	);
	assert(exprClause);
	const expr = exprClause.$expr as { $and: Array<Record<string, unknown>> };
	assertEquals(expr.$and.length, 2);
	assertEquals(
		expr.$and.map((clause) => {
			const rm = clause.$regexMatch as Record<string, unknown>;
			assertEquals(rm.input, "$report_number_norm");
			assertEquals(rm.options, "i");
			return rm.regex;
		}),
		["12", "ی"],
	);
	assertEquals(match.$and.length, 2);
});

Deno.test("type filter uses facility damage $size inside $expr", () => {
	const base = analysisBaseMatch({});
	const damage = prepareAnalysisFilters({
		analysis: "holiday",
		type: "damage",
	});
	const damageMatch = analysisMatch(damage, base);
	const damageExpr =
		(damageMatch.$and as any[]).find((clause) => "$expr" in clause).$expr;
	assertEquals(damageExpr, {
		$eq: [
			{
				$gt: [
					{
						$size: {
							$ifNull: ["$facility_damage_dtos", []],
						},
					},
					0,
				],
			},
			true,
		],
	});

	const crash = prepareAnalysisFilters({
		analysis: "holiday",
		type: "crash",
	});
	const crashExpr =
		(analysisMatch(crash, base).$and as any[]).find((clause) =>
			"$expr" in clause
		).$expr;
	assertEquals(crashExpr.$eq[1], false);
});

Deno.test("number and type share one combined $expr", () => {
	const base = analysisBaseMatch({});
	const filters = prepareAnalysisFilters({
		analysis: "holiday",
		number: "۱۲ ي",
		type: "damage",
	});
	const match = analysisMatch(filters, base);
	assertEquals(Object.keys(match), ["$and"]);

	const exprClauses = (match.$and as any[]).filter((clause) =>
		"$expr" in clause
	);
	assertEquals(exprClauses.length, 1);
	const expr = exprClauses[0].$expr as { $and: unknown[] };
	assertEquals(expr.$and.length, 3);
	assert(JSON.stringify(expr).includes("$facility_damage_dtos"));
});

Deno.test("date and send bounds use Tehran local day ranges", () => {
	const base = analysisBaseMatch({});
	const filters = prepareAnalysisFilters({
		analysis: "holiday",
		dateFrom: "2026-11-19",
		dateTo: "2026-11-20",
		sendFrom: "2026-11-18",
		sendTo: "2026-11-21",
	});
	const match = analysisMatch(filters, base);
	const clauses = match.$and as any[];

	const dateClause = clauses.find((clause) => clause.date_of_accident);
	assertEquals(dateClause.date_of_accident, {
		$gte: moment("2026-11-19").startOf("day").toDate(),
		$lte: moment("2026-11-20").endOf("day").toDate(),
	});
	const sendClause = clauses.find((clause) => clause.reported_at);
	assertEquals(sendClause.reported_at, {
		$gte: moment("2026-11-18").startOf("day").toDate(),
		$lte: moment("2026-11-21").endOf("day").toDate(),
	});
});

Deno.test("travelDirection, vehicle and cargo build their match shapes", () => {
	const base = analysisBaseMatch({});

	const directionFilters = prepareAnalysisFilters({
		analysis: "holiday",
		travelDirection: "WEST",
	});
	const directionClause =
		(analysisMatch(directionFilters, base).$and as any[])
			.find((clause) => clause.$or);
	assert(directionClause);
	assertEquals(directionClause.$or.length, 2);
	assertEquals(
		directionClause.$or[0].travel_direction.$regex,
		directionPattern("WEST"),
	);
	assert(
		directionClause.$or[1].dynamic_answers.$elemMatch.question_key.$regex
			.includes("direction"),
	);

	const vehicleFilters = prepareAnalysisFilters({
		analysis: "holiday",
		vehicle: "وانت بار",
	});
	const vehicleClause = (analysisMatch(vehicleFilters, base).$and as any[])
		.find((clause) => clause.$or);
	assert(vehicleClause);
	assertEquals(vehicleClause.$or.length, 2);
	const vehicleValues = vehicleClause.$or[0]["vehicle_dtos.vehicle_type.name"]
		.$in as string[];
	assert(vehicleValues.includes("وانت"));
	assert(vehicleValues.includes("وانت بار"));
	assert(
		vehicleClause.$or[1].dynamic_answers.$elemMatch.question_key.$regex
			.includes("vehicleType"),
	);

	const cargoFilters = prepareAnalysisFilters({
		analysis: "holiday",
		cargo: "مواد خطرناک",
	});
	const cargoClause = (analysisMatch(cargoFilters, base).$and as any[])
		.find((clause) =>
			clause.$and &&
			clause.$and.some((inner: any) => "dynamic_answers" in inner)
		);
	assert(cargoClause);
	assertEquals(cargoClause.$and.length, 2);
	const cargoEntry = cargoClause.$and[0];
	const cargoMatch = cargoEntry.dynamic_answers.$elemMatch;
	assert(cargoMatch.question_key.$regex.includes("cargo"));
	assert(cargoMatch.$or[0].value.$in.includes("مواد خطرناک"));
	assert(cargoMatch.$or[1].answer_name.$in.includes("مواد خطرناک"));
	const eligible = cargoClause.$and[1];
	assert(eligible.$or);
	const eligibleTypes = eligible.$or[0]["vehicle_dtos.vehicle_type.name"]
		.$in as string[];
	assert(eligibleTypes.includes("وانت"));
	assert(eligibleTypes.includes("کامیون"));
	assert(
		eligible.$or[1].dynamic_answers.$elemMatch.question_key.$regex.includes(
			"vehicleType",
		),
	);
});

Deno.test("remaining match clauses carry status and alias sets", () => {
	const base = analysisBaseMatch({});
	const officerId = "aaaaaaaaaaaaaaaaaaaaaaaa";
	const filters = prepareAnalysisFilters({
		analysis: "holiday",
		status: "completed",
		severity: "فوتی",
		collision: "برخورد با وسیله پارک شده",
		lighting: "شب با نور کافی",
		weather: "مه الود",
		officerIds: [officerId],
	});
	const clauses = analysisMatch(filters, base).$and as any[];
	const findKey = (key: string) =>
		clauses.find((clause) => key in clause) as Record<string, any>;

	assertEquals(findKey("review_status").review_status, "completed");

	const severityValues = findKey("type.name")["type.name"].$in as string[];
	assert(severityValues.includes("فوتی"));
	assert(severityValues.includes("فوتی در صحنه"));

	const collisionValues = findKey(
		"collision_type.name",
	)["collision_type.name"].$in as string[];
	assert(collisionValues.includes("برخورد با وسیله پارک‌شده"));
	assert(collisionValues.includes("برخورد با وسیله پارک شده"));

	const lightingValues = findKey("light_status.name")["light_status.name"]
		.$in as string[];
	assert(lightingValues.includes("شب با روشنایی"));
	assert(lightingValues.includes("شب با نور کافی"));

	const weatherValues = findKey("air_statuses.name")["air_statuses.name"]
		.$in as string[];
	assert(weatherValues.includes("مه‌آلود"));
	assert(weatherValues.includes("مه الود"));

	const officerValues = findKey("officer._id")["officer._id"].$in as any[];
	assertEquals(officerValues.length, 1);
	assertEquals(officerValues[0].toString(), officerId);
});

Deno.test("baseBoundsPipeline groups min and max Tehran civil dates", () => {
	const base = analysisBaseMatch({ "officer.level": "Patrol" });
	const date = tehranCivilDate();
	assertEquals(baseBoundsPipeline(base), [
		{ $match: base },
		{
			$group: {
				_id: null,
				min: { $min: date },
				max: { $max: date },
			},
		},
	]);
});

const threePeriods = () =>
	buildAnalysisPeriods("month", {
		startIso: "2026-03-21",
		endIso: "2026-05-22",
	});

Deno.test("analysis formatting uses Persian digits and em dash denominators", () => {
	assertEquals(formatAnalysisCount(1234), "۱٬۲۳۴");
	assertEquals(formatAnalysisCount(0), "۰");
	assertEquals(formatAnalysisPercent(1, 0), "—");
	assertEquals(formatAnalysisPercent(1, 3), "۳۳.۳٪");
	assertEquals(formatAnalysisPercent(1, 2), "۵۰.۰٪");
	assertEquals(formatAnalysisPercent(0, 4), "۰.۰٪");
});

Deno.test("buildAnalysisPeriods generates Jalali months and years", () => {
	assertEquals(threePeriods(), [
		{
			key: "1405-01",
			label: "فروردین ۱۴۰۵",
			startIso: "2026-03-21",
			endIso: "2026-04-20",
		},
		{
			key: "1405-02",
			label: "اردیبهشت ۱۴۰۵",
			startIso: "2026-04-21",
			endIso: "2026-05-21",
		},
		{
			key: "1405-03",
			label: "خرداد ۱۴۰۵",
			startIso: "2026-05-22",
			endIso: "2026-06-21",
		},
	]);
	assertEquals(
		buildAnalysisPeriods("month", {
			startIso: "2026-03-21",
			endIso: "2026-05-21",
		}).map((period) => period.key),
		["1405-01", "1405-02"],
	);
	assertEquals(
		buildAnalysisPeriods("year", {
			startIso: "2026-03-21",
			endIso: "2027-03-20",
		}),
		[{
			key: "1405",
			label: "۱۴۰۵",
			startIso: "2026-03-21",
			endIso: "2027-03-20",
		}],
	);
	assertEquals(
		buildAnalysisPeriods("month", {
			startIso: "2026-06-01",
			endIso: "2026-05-01",
		}),
		[],
	);
	assertEquals(buildAnalysisPeriods("month", {}), []);
	assertEquals(
		buildAnalysisPeriods("month", { startIso: "2026-03-21" }),
		[],
	);
	assertEquals(
		buildAnalysisPeriods("month", { endIso: "2026-05-21" }),
		[],
	);
	assertEquals(
		buildAnalysisPeriods("month", {
			startIso: "bad",
			endIso: "2026-05-21",
		}),
		[],
	);
	assertEquals(
		buildAnalysisPeriods("month", {
			startIso: "2026-03-21",
			endIso: "2600-03-20",
		}).length,
		5000,
	);
	assertEquals(periodKeyForCivilDate("month", "2026-05-01"), "1405-02");
	assertEquals(periodKeyForCivilDate("year", "2026-05-01"), "1405");
});

Deno.test("buildAnalysisModel holiday buckets Fridays and manual holidays by month", () => {
	const model = buildAnalysisModel({
		filters: prepareAnalysisFilters({
			analysis: "holiday",
			holidays: ["2026-11-22"],
		}),
		total: 5,
		groups: [
			{ _id: "2026-11-20", n: 2 },
			{ _id: "2026-11-19", n: 1 },
			{ _id: "2026-11-22", n: 1 },
			{ _id: "2026-11-21", n: 1 },
		],
		periods: [],
	});
	assertEquals(model.analysis, "holiday");
	assertEquals(model.total, 5);
	assertEquals(model.empty, false);
	assertEquals(model.periods, 0);
	assertEquals(model.kpis, [
		{ label: "کل تصادفات", value: "۵" },
		{ label: "تصادفات تعطیل", value: "۳" },
		{ label: "سهم تصادفات تعطیل", value: "۶۰.۰٪" },
		{ label: "تصادفات غیرتعطیل", value: "۲" },
	]);
	assertEquals(model.table.headers, ["ماه", "تعطیل", "غیرتعطیل", "مجموع"]);
	assertEquals(model.table.rows.length, 12);
	assertEquals(model.table.rows[7], ["آبان", "۲", "۲", "۴"]);
	assertEquals(model.table.rows[8], ["آذر", "۱", "۰", "۱"]);
	const chart = model.chart;
	assertEquals(chart.kind, "grouped-bar");
	if (chart.kind !== "grouped-bar") return;
	assertEquals(chart.categories, [...ANALYSIS_MONTHS]);
	assertEquals(chart.series[0].name, "تعطیل");
	assertEquals(chart.series[0].values[7], 2);
	assertEquals(chart.series[0].values[8], 1);
	assertEquals(chart.series[1].name, "غیرتعطیل");
	assertEquals(chart.series[1].values[7], 2);
	assertEquals(chart.series[1].values[8], 0);
});

Deno.test("buildAnalysisModel hour builds a Saturday-first heatmap", () => {
	const model = buildAnalysisModel({
		filters: prepareAnalysisFilters({ analysis: "hour" }),
		total: 3,
		groups: [
			{ _id: { day: 7, hour: 7 }, n: 2 },
			{ _id: { day: 6, hour: 23 }, n: 1 },
		],
		periods: [],
	});
	assertEquals(model.periods, 0);
	assertEquals(model.kpis, [
		{ label: "کل تصادفات", value: "۳" },
		{ label: "ساعت اوج", value: "۰۷:۰۰" },
		{ label: "روز اوج", value: "شنبه" },
		{ label: "بیشترین تعداد در یک ساعت", value: "۲" },
	]);
	assertEquals(model.table.headers.length, 26);
	assertEquals(model.table.headers[0], "روز هفته");
	assertEquals(model.table.headers[1], "۰۰:۰۰");
	assertEquals(model.table.headers[24], "۲۳:۰۰");
	assertEquals(model.table.headers[25], "مجموع");
	assertEquals(model.table.rows.length, 7);
	assertEquals(model.table.rows[0][0], "شنبه");
	assertEquals(model.table.rows[0][8], "۲");
	assertEquals(model.table.rows[0][25], "۲");
	assertEquals(model.table.rows[6][0], "جمعه");
	assertEquals(model.table.rows[6][24], "۱");
	assertEquals(model.table.rows[6][25], "۱");
	const chart = model.chart;
	assertEquals(chart.kind, "heatmap");
	if (chart.kind !== "heatmap") return;
	assertEquals(chart.days, [...ANALYSIS_DAYS]);
	assertEquals(chart.hours.length, 24);
	assertEquals(chart.hours[23], 23);
	assertEquals(chart.matrix[0][7], 2);
	assertEquals(chart.matrix[6][23], 1);
	assertEquals(chart.hourTotals[7], 2);
	assertEquals(chart.hourTotals[23], 1);
	assertEquals(chart.dayTotals[0], 2);
	assertEquals(chart.dayTotals[6], 1);
});

Deno.test("buildAnalysisModel collision canonicalises aliases and adds off-list", () => {
	const model = buildAnalysisModel({
		filters: prepareAnalysisFilters({ analysis: "collision" }),
		total: 4,
		groups: [
			{ _id: "واژگونی و سقوط", n: 2 },
			{ _id: "برخورد با وسیله پارک شده", n: 1 },
			{ _id: "ناموجود", n: 1 },
		],
		periods: [],
	});
	assertEquals(model.periods, 0);
	assertEquals(model.kpis, [
		{ label: "کل تصادفات", value: "۴" },
		{ label: "نوع برخورد غالب", value: "واژگونی و سقوط" },
		{ label: "تعداد نوع غالب", value: "۲" },
		{ label: "سهم نوع غالب", value: "۵۰.۰٪" },
	]);
	assertEquals(model.table.headers, ["عنوان", "تعداد", "سهم از کل"]);
	assertEquals(model.table.rows.length, 21);
	assertEquals(model.table.rows[1], ["واژگونی و سقوط", "۲", "۵۰.۰٪"]);
	assertEquals(model.table.rows[8], [
		"برخورد با وسیله پارک‌شده",
		"۱",
		"۲۵.۰٪",
	]);
	assertEquals(model.table.rows[20], [ANALYSIS_OFF_LIST, "۱", "۲۵.۰٪"]);
	const chart = model.chart;
	assertEquals(chart.kind, "hbar");
	if (chart.kind !== "hbar") return;
	assertEquals(chart.items.length, 21);
	assertEquals(
		chart.items.find((item) => item.label === "برخورد با وسیله پارک‌شده"),
		{ label: "برخورد با وسیله پارک‌شده", count: 1, share: 25 },
	);
	assertEquals(chart.items[20], {
		label: ANALYSIS_OFF_LIST,
		count: 1,
		share: 25,
	});

	const canonicalOnly = buildAnalysisModel({
		filters: prepareAnalysisFilters({ analysis: "collision" }),
		total: 1,
		groups: [{ _id: "واژگونی و سقوط", n: 1 }],
		periods: [],
	});
	assertEquals(canonicalOnly.table.rows.length, 20);
	const onlyChart = canonicalOnly.chart;
	assertEquals(onlyChart.kind, "hbar");
	if (onlyChart.kind !== "hbar") return;
	assertEquals(onlyChart.items.length, 20);
});

Deno.test("buildAnalysisModel severity maps aliases and off-list", () => {
	const model = buildAnalysisModel({
		filters: prepareAnalysisFilters({ analysis: "severity" }),
		total: 4,
		groups: [
			{ _id: "جرحی", n: 2 },
			{ _id: "فوتی", n: 1 },
			{ _id: "خارج", n: 1 },
		],
		periods: [],
	});
	assertEquals(model.kpis, [
		{ label: "کل تصادفات", value: "۴" },
		{ label: "خسارتی", value: "۰ · ۰.۰٪" },
		{ label: "جرحی", value: "۲ · ۵۰.۰٪" },
		{ label: "فوتی در صحنه", value: "۱ · ۲۵.۰٪" },
	]);
	assertEquals(model.table.headers, ["عنوان", "تعداد", "سهم از کل"]);
	assertEquals(model.table.rows, [
		["خسارتی", "۰", "۰.۰٪"],
		["جرحی", "۲", "۵۰.۰٪"],
		["فوتی در صحنه", "۱", "۲۵.۰٪"],
		[ANALYSIS_OFF_LIST, "۱", "۲۵.۰٪"],
	]);
	const chart = model.chart;
	assertEquals(chart.kind, "hbar");
	if (chart.kind !== "hbar") return;
	assertEquals(chart.items.map((item) => item.label), [
		"خسارتی",
		"جرحی",
		"فوتی در صحنه",
		ANALYSIS_OFF_LIST,
	]);
	assertEquals(chart.items.map((item) => item.count), [0, 2, 1, 1]);
	assertEquals(chart.items.map((item) => item.share), [0, 50, 25, 25]);

	const zero = buildAnalysisModel({
		filters: prepareAnalysisFilters({ analysis: "severity" }),
		total: 0,
		groups: [],
		periods: [],
	});
	assertEquals(zero.kpis, [
		{ label: "کل تصادفات", value: "۰" },
		{ label: "خسارتی", value: "۰ · —" },
		{ label: "جرحی", value: "۰ · —" },
		{ label: "فوتی در صحنه", value: "۰ · —" },
	]);
	const zeroChart = zero.chart;
	assertEquals(zeroChart.kind, "hbar");
	if (zeroChart.kind !== "hbar") return;
	assertEquals(zeroChart.items.map((item) => item.share), [
		null,
		null,
		null,
	]);
});

Deno.test("buildAnalysisModel count aligns rows to generated periods", () => {
	const model = buildAnalysisModel({
		filters: prepareAnalysisFilters({ analysis: "count" }),
		total: 4,
		groups: [{ _id: "2026-05-01", n: 4 }],
		periods: threePeriods(),
	});
	assertEquals(model.periods, 3);
	assertEquals(model.kpis, [
		{ label: "کل تصادفات", value: "۴" },
		{ label: "تعداد دوره‌ها", value: "۳" },
		{ label: "بیشترین تعداد در دوره", value: "۴" },
		{ label: "میانگین در دوره", value: "۱.۳" },
	]);
	assertEquals(model.table, {
		headers: ["دوره", "شمار تصادفات"],
		rows: [
			["فروردین ۱۴۰۵", "۰"],
			["اردیبهشت ۱۴۰۵", "۴"],
			["خرداد ۱۴۰۵", "۰"],
		],
	});
	assertEquals(model.chart, {
		kind: "bar",
		categories: ["فروردین ۱۴۰۵", "اردیبهشت ۱۴۰۵", "خرداد ۱۴۰۵"],
		series: [{ name: "تعداد تصادف", values: [0, 4, 0] }],
	});
});

Deno.test("buildAnalysisModel fatal reports severe shares per period", () => {
	const model = buildAnalysisModel({
		filters: prepareAnalysisFilters({ analysis: "fatal" }),
		total: 5,
		groups: [
			{ _id: { date: "2026-04-01", severity: "جرحی" }, n: 2 },
			{ _id: { date: "2026-04-01", severity: "خارج" }, n: 1 },
			{ _id: { date: "2026-05-01", severity: "جرحی" }, n: 1 },
			{ _id: { date: "2026-05-01", severity: "فوتی" }, n: 1 },
		],
		periods: threePeriods(),
	});
	assertEquals(model.periods, 3);
	assertEquals(model.kpis, [
		{ label: "کل تصادفات", value: "۵" },
		{ label: "تصادفات شدید", value: "۴" },
		{ label: "فوتی در صحنه", value: "۱" },
		{ label: "سهم فوتی از شدید", value: "۲۵.۰٪" },
	]);
	assertEquals(model.table.headers, [
		"دوره",
		"جرحی",
		"فوتی در صحنه",
		"شدید",
		"سهم فوتی از شدید",
	]);
	assertEquals(model.table.rows, [
		["فروردین ۱۴۰۵", "۲", "۰", "۲", "۰.۰٪"],
		["اردیبهشت ۱۴۰۵", "۱", "۱", "۲", "۵۰.۰٪"],
		["خرداد ۱۴۰۵", "۰", "۰", "۰", "—"],
	]);
	assertEquals(model.chart, {
		kind: "bar",
		categories: ["فروردین ۱۴۰۵", "اردیبهشت ۱۴۰۵", "خرداد ۱۴۰۵"],
		series: [{ name: "درصد فوتی از شدید", values: [0, 50, null] }],
	});
});

Deno.test("buildAnalysisModel night counts lit and unlit by period", () => {
	const model = buildAnalysisModel({
		filters: prepareAnalysisFilters({ analysis: "night" }),
		total: 8,
		groups: [
			{ _id: { date: "2026-04-01", light: "شب با نور کافی" }, n: 2 },
			{ _id: { date: "2026-04-01", light: "روز" }, n: 1 },
			{ _id: { date: "2026-04-01", light: "نامشخص" }, n: 1 },
			{ _id: { date: "2026-05-01", light: "شب با نور ناکافی" }, n: 3 },
			{ _id: { date: "2026-05-01", light: "غروب" }, n: 1 },
		],
		periods: threePeriods(),
	});
	assertEquals(model.periods, 3);
	assertEquals(model.kpis, [
		{ label: "کل تصادفات", value: "۸" },
		{ label: "تصادفات شب", value: "۵" },
		{ label: "سهم شب از کل", value: "۶۲.۵٪" },
		{ label: "شب بدون روشنایی", value: "۳" },
	]);
	assertEquals(model.table.headers, [
		"دوره",
		"شب با روشنایی",
		"شب بدون روشنایی",
		"کل شب",
		"کل تصادفات",
		"سهم شب",
	]);
	assertEquals(model.table.rows, [
		["فروردین ۱۴۰۵", "۲", "۰", "۲", "۴", "۵۰.۰٪"],
		["اردیبهشت ۱۴۰۵", "۰", "۳", "۳", "۴", "۷۵.۰٪"],
		["خرداد ۱۴۰۵", "۰", "۰", "۰", "۰", "—"],
	]);
	assertEquals(model.chart, {
		kind: "grouped-bar",
		categories: ["فروردین ۱۴۰۵", "اردیبهشت ۱۴۰۵", "خرداد ۱۴۰۵"],
		series: [
			{ name: "شب با روشنایی", values: [2, 0, 0] },
			{ name: "شب بدون روشنایی", values: [0, 3, 0] },
		],
	});
});

Deno.test("buildAnalysisModel impact all and single option shapes", () => {
	const periods = threePeriods();
	const groups = [
		{ _id: { date: "2026-04-01", collision: "واژگونی و سقوط" }, n: 2 },
		{ _id: { date: "2026-04-01", collision: "خروج از جاده" }, n: 1 },
		{ _id: { date: "2026-05-01", collision: "واژگونی و سقوط" }, n: 1 },
		{ _id: { date: "2026-05-01", collision: "ایجاد حریق" }, n: 1 },
		{ _id: { date: "2026-05-01", collision: "ناموجود" }, n: 1 },
	];
	const all = buildAnalysisModel({
		filters: prepareAnalysisFilters({ analysis: "impact" }),
		total: 6,
		groups,
		periods,
	});
	assertEquals(all.periods, 3);
	assertEquals(all.kpis, [
		{ label: "کل تصادفات", value: "۶" },
		{ label: "تعداد نوع انتخابی", value: "۶" },
		{ label: "سهم از کل", value: "۱۰۰.۰٪" },
		{ label: "تعداد دوره‌ها", value: "۳" },
	]);
	assertEquals(all.table.headers, [
		"دوره",
		"نوع برخورد",
		"تعداد",
		"سهم از کل",
	]);
	assertEquals(all.table.rows.length, 21 * 3);
	const findRow = (
		model: typeof all,
		periodLabel: string,
		optionLabel: string,
	) => model.table.rows.find((row) =>
		row[0] === periodLabel && row[1] === optionLabel
	);
	assertEquals(findRow(all, "فروردین ۱۴۰۵", "واژگونی و سقوط"), [
		"فروردین ۱۴۰۵",
		"واژگونی و سقوط",
		"۲",
		"۶۶.۷٪",
	]);
	assertEquals(findRow(all, "فروردین ۱۴۰۵", "خروج از جاده"), [
		"فروردین ۱۴۰۵",
		"خروج از جاده",
		"۱",
		"۳۳.۳٪",
	]);
	assertEquals(findRow(all, "اردیبهشت ۱۴۰۵", "ایجاد حریق"), [
		"اردیبهشت ۱۴۰۵",
		"ایجاد حریق",
		"۱",
		"۳۳.۳٪",
	]);
	assertEquals(findRow(all, "اردیبهشت ۱۴۰۵", ANALYSIS_OFF_LIST), [
		"اردیبهشت ۱۴۰۵",
		ANALYSIS_OFF_LIST,
		"۱",
		"۳۳.۳٪",
	]);
	assertEquals(findRow(all, "خرداد ۱۴۰۵", "واژگونی و سقوط"), [
		"خرداد ۱۴۰۵",
		"واژگونی و سقوط",
		"۰",
		"—",
	]);
	assertEquals(
		all.table.rows.filter((row) => row[0] === "فروردین ۱۴۰۵").length,
		21,
	);
	assertEquals(all.chart, {
		kind: "stacked-bar",
		categories: ["فروردین ۱۴۰۵", "اردیبهشت ۱۴۰۵", "خرداد ۱۴۰۵"],
		series: [
			{ name: "واژگونی و سقوط", values: [2, 1, 0] },
			{ name: "خروج از جاده", values: [1, 0, 0] },
			{ name: "ایجاد حریق", values: [0, 1, 0] },
			{ name: ANALYSIS_OFF_LIST, values: [0, 1, 0] },
		],
	});

	const single = buildAnalysisModel({
		filters: prepareAnalysisFilters({
			analysis: "impact",
			impact: "واژگونی و سقوط",
		}),
		total: 6,
		groups,
		periods,
	});
	assertEquals(single.kpis, [
		{ label: "کل تصادفات", value: "۶" },
		{ label: "تعداد نوع انتخابی", value: "۳" },
		{ label: "سهم از کل", value: "۵۰.۰٪" },
		{ label: "تعداد دوره‌ها", value: "۳" },
	]);
	assertEquals(single.table, {
		headers: ["دوره", "نوع برخورد", "تعداد", "سهم از کل"],
		rows: [
			["فروردین ۱۴۰۵", "واژگونی و سقوط", "۲", "۶۶.۷٪"],
			["اردیبهشت ۱۴۰۵", "واژگونی و سقوط", "۱", "۳۳.۳٪"],
			["خرداد ۱۴۰۵", "واژگونی و سقوط", "۰", "—"],
		],
	});
	assertEquals(single.chart, {
		kind: "bar",
		categories: ["فروردین ۱۴۰۵", "اردیبهشت ۱۴۰۵", "خرداد ۱۴۰۵"],
		series: [{ name: "واژگونی و سقوط", values: [2, 1, 0] }],
	});
});

Deno.test("buildAnalysisModel empty input keeps zero tables and charts", () => {
	const periods = threePeriods();
	const build = (set: Record<string, unknown>, temporal: boolean) =>
		buildAnalysisModel({
			filters: prepareAnalysisFilters(set),
			total: 0,
			groups: [],
			periods: temporal ? periods : [],
		});

	const holiday = build({ analysis: "holiday" }, false);
	assertEquals(holiday.empty, true);
	assertEquals(holiday.periods, 0);
	assertEquals(holiday.kpis, [
		{ label: "کل تصادفات", value: "۰" },
		{ label: "تصادفات تعطیل", value: "۰" },
		{ label: "سهم تصادفات تعطیل", value: "—" },
		{ label: "تصادفات غیرتعطیل", value: "۰" },
	]);
	assertEquals(holiday.table.rows.length, 12);
	assertEquals(holiday.table.rows[0], ["فروردین", "۰", "۰", "۰"]);
	const holidayChart = holiday.chart;
	assertEquals(holidayChart.kind, "grouped-bar");
	if (holidayChart.kind !== "grouped-bar") return;
	assertEquals(holidayChart.series[0].values, new Array(12).fill(0));
	assertEquals(holidayChart.series[1].values, new Array(12).fill(0));

	const hour = build({ analysis: "hour" }, false);
	assertEquals(hour.empty, true);
	assertEquals(hour.periods, 0);
	assertEquals(hour.kpis, [
		{ label: "کل تصادفات", value: "۰" },
		{ label: "ساعت اوج", value: "—" },
		{ label: "روز اوج", value: "—" },
		{ label: "بیشترین تعداد در یک ساعت", value: "۰" },
	]);
	assertEquals(hour.table.headers.length, 26);
	assertEquals(hour.table.rows.length, 7);
	assertEquals(hour.table.rows[0][25], "۰");
	const hourChart = hour.chart;
	assertEquals(hourChart.kind, "heatmap");
	if (hourChart.kind !== "heatmap") return;
	assertEquals(
		hourChart.matrix,
		Array.from({ length: 7 }, () => new Array(24).fill(0)),
	);
	assertEquals(hourChart.hourTotals, new Array(24).fill(0));
	assertEquals(hourChart.dayTotals, new Array(7).fill(0));

	const collision = build({ analysis: "collision" }, false);
	assertEquals(collision.empty, true);
	assertEquals(collision.kpis, [
		{ label: "کل تصادفات", value: "۰" },
		{ label: "نوع برخورد غالب", value: "—" },
		{ label: "تعداد نوع غالب", value: "۰" },
		{ label: "سهم نوع غالب", value: "—" },
	]);
	assertEquals(collision.table.rows.length, 20);
	const collisionChart = collision.chart;
	assertEquals(collisionChart.kind, "hbar");
	if (collisionChart.kind !== "hbar") return;
	assertEquals(collisionChart.items.length, 20);
	assert(
		collisionChart.items.every((item) =>
			item.share === null && item.count === 0
		),
	);

	const severity = build({ analysis: "severity" }, false);
	assertEquals(severity.empty, true);
	assertEquals(severity.kpis, [
		{ label: "کل تصادفات", value: "۰" },
		{ label: "خسارتی", value: "۰ · —" },
		{ label: "جرحی", value: "۰ · —" },
		{ label: "فوتی در صحنه", value: "۰ · —" },
	]);
	assertEquals(severity.table.rows.length, 3);
	const severityChart = severity.chart;
	assertEquals(severityChart.kind, "hbar");
	if (severityChart.kind !== "hbar") return;
	assertEquals(severityChart.items.length, 3);

	const count = build({ analysis: "count" }, true);
	assertEquals(count.empty, true);
	assertEquals(count.periods, 3);
	assertEquals(count.kpis, [
		{ label: "کل تصادفات", value: "۰" },
		{ label: "تعداد دوره‌ها", value: "۳" },
		{ label: "بیشترین تعداد در دوره", value: "۰" },
		{ label: "میانگین در دوره", value: "۰.۰" },
	]);
	assertEquals(count.table.rows, [
		["فروردین ۱۴۰۵", "۰"],
		["اردیبهشت ۱۴۰۵", "۰"],
		["خرداد ۱۴۰۵", "۰"],
	]);
	assertEquals(count.chart, {
		kind: "bar",
		categories: ["فروردین ۱۴۰۵", "اردیبهشت ۱۴۰۵", "خرداد ۱۴۰۵"],
		series: [{ name: "تعداد تصادف", values: [0, 0, 0] }],
	});

	const fatal = build({ analysis: "fatal" }, true);
	assertEquals(fatal.empty, true);
	assertEquals(fatal.periods, 3);
	assertEquals(fatal.kpis, [
		{ label: "کل تصادفات", value: "۰" },
		{ label: "تصادفات شدید", value: "۰" },
		{ label: "فوتی در صحنه", value: "۰" },
		{ label: "سهم فوتی از شدید", value: "—" },
	]);
	assertEquals(fatal.table.rows.length, 3);
	assert(fatal.table.rows.every((row) => row[4] === "—"));
	assertEquals(fatal.chart, {
		kind: "bar",
		categories: ["فروردین ۱۴۰۵", "اردیبهشت ۱۴۰۵", "خرداد ۱۴۰۵"],
		series: [{
			name: "درصد فوتی از شدید",
			values: [null, null, null],
		}],
	});

	const night = build({ analysis: "night" }, true);
	assertEquals(night.empty, true);
	assertEquals(night.periods, 3);
	assertEquals(night.kpis, [
		{ label: "کل تصادفات", value: "۰" },
		{ label: "تصادفات شب", value: "۰" },
		{ label: "سهم شب از کل", value: "—" },
		{ label: "شب بدون روشنایی", value: "۰" },
	]);
	assertEquals(night.table.rows.length, 3);
	assert(night.table.rows.every((row) => row[5] === "—"));
	assertEquals(night.chart, {
		kind: "grouped-bar",
		categories: ["فروردین ۱۴۰۵", "اردیبهشت ۱۴۰۵", "خرداد ۱۴۰۵"],
		series: [
			{ name: "شب با روشنایی", values: [0, 0, 0] },
			{ name: "شب بدون روشنایی", values: [0, 0, 0] },
		],
	});

	const impact = build({ analysis: "impact" }, true);
	assertEquals(impact.empty, true);
	assertEquals(impact.periods, 3);
	assertEquals(impact.kpis, [
		{ label: "کل تصادفات", value: "۰" },
		{ label: "تعداد نوع انتخابی", value: "۰" },
		{ label: "سهم از کل", value: "—" },
		{ label: "تعداد دوره‌ها", value: "۳" },
	]);
	assertEquals(impact.table.rows.length, 20 * 3);
	assertEquals(impact.chart, {
		kind: "stacked-bar",
		categories: ["فروردین ۱۴۰۵", "اردیبهشت ۱۴۰۵", "خرداد ۱۴۰۵"],
		series: [],
	});

	const impactSingle = build({
		analysis: "impact",
		impact: "واژگونی و سقوط",
	}, true);
	assertEquals(impactSingle.empty, true);
	assertEquals(impactSingle.table.rows, [
		["فروردین ۱۴۰۵", "واژگونی و سقوط", "۰", "—"],
		["اردیبهشت ۱۴۰۵", "واژگونی و سقوط", "۰", "—"],
		["خرداد ۱۴۰۵", "واژگونی و سقوط", "۰", "—"],
	]);
	assertEquals(impactSingle.chart, {
		kind: "bar",
		categories: ["فروردین ۱۴۰۵", "اردیبهشت ۱۴۰۵", "خرداد ۱۴۰۵"],
		series: [{ name: "واژگونی و سقوط", values: [0, 0, 0] }],
	});
});

// ---------------------------------------------------------------------------
// Validator shape
// ---------------------------------------------------------------------------

import {
	assert as structAssert,
	create as structCreate,
	type Document,
} from "@deps";
import { getOversightAnalysisValidator } from "../src/incident_report/oversight/getOversightAnalysis/getOversightAnalysis.val.ts";

const validateAnalysisDetails = (details: Document) =>
	structAssert(details, getOversightAnalysisValidator() as never);

const rejectReason = (details: Document): string => {
	try {
		validateAnalysisDetails(details);
	} catch (cause) {
		return (cause as Error).message ?? String(cause);
	}
	return "";
};

Deno.test("getOversightAnalysis validator accepts the full set and rejects bad shapes", () => {
	const full = {
		organizationId: "507f1f77bcf86cd799439011",
		analysis: "impact",
		period: "year",
		impact: "واژگونی و سقوط",
		dateFrom: "2026-03-21",
		dateTo: "2027-03-20",
		sendFrom: "2026-03-21",
		sendTo: "2027-03-20",
		number: "۱۲-ي",
		type: "damage",
		status: "completed",
		severity: "فوتی در صحنه",
		collision: "برخورد با وسیله پارک‌شده",
		officerIds: ["507f1f77bcf86cd799439011"],
		travelDirection: "WEST",
		lighting: "شب با روشنایی",
		weather: "مه‌آلود",
		vehicle: "وانت بار",
		cargo: "مواد خطرناک",
		holidays: ["2026-11-19"],
	};
	assertEquals(rejectReason({ set: full, get: {} }), "");
	assertEquals(rejectReason({ set: { analysis: "holiday" }, get: {} }), "");
	assertEquals(rejectReason({ set: { analysis: "holiday" }, get: {} }), "");

	// Unknown keys are refused, not silently ignored.
	assert(
		rejectReason({ set: { analysis: "holiday", bogus: 1 }, get: {} })
			.length > 0,
	);
	// Unknown analysis and type values are refused.
	assert(
		rejectReason({ set: { analysis: "bogus" }, get: {} }).includes("bogus"),
	);
	assert(
		rejectReason({ set: { analysis: "holiday", type: "defect" }, get: {} })
			.includes("defect"),
	);
	// Holidays must be strings.
	assert(
		rejectReason({ set: { analysis: "holiday", holidays: [123] }, get: {} })
			.length > 0,
	);

	// The create path accepts the same valid details.
	assertEquals(
		Boolean(
			structCreate(
				{ set: full, get: {} } as Document,
				getOversightAnalysisValidator() as never,
			),
		),
		true,
	);
});

// ---------------------------------------------------------------------------
// Act behaviour, against real documents
// ---------------------------------------------------------------------------

import {
	assertExists,
	assertRejects,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import { jwt, MongoClient, ObjectId } from "@deps";
import {
	accident,
	coreApp,
	getAtcsWithServices,
	incident_report,
	organization,
	road,
	user,
} from "../mod.ts";
import { jwtTokenKey } from "@lib";
import type { AnalysisModel } from "../src/incident_report/oversight/analysis/analysisModel.ts";

const RUN = `${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;

const makeToken = async (userId: string) =>
	await jwt.create(
		{ alg: "HS512", typ: "JWT" },
		{ _id: userId, exp: jwt.getNumericDate(60 * 60) },
		jwtTokenKey,
	);

const analysisReport = async (
	set: Document,
	userId?: ObjectId,
): Promise<AnalysisModel> => {
	const headers = new Headers();
	if (userId) headers.set("token", await makeToken(userId.toString()));
	coreApp.contextFns.addContexts({ Headers: headers } as never);
	const act = getAtcsWithServices().main["incident_report"][
		"getOversightAnalysis"
	];
	assertExists(act, "incident_report.getOversightAnalysis is registered");
	for (const pre of act.preAct ?? []) await pre();
	const details = { set, get: {} };
	const validated = act.validationRunType === "create"
		? structCreate(details as Document, act.validator as never)
		: (structAssert(details as Document, act.validator as never), details);
	return await act.fn({
		service: "main",
		model: "incident_report",
		act: "getOversightAnalysis",
		details: validated,
	} as never) as AnalysisModel;
};

let seq = 0;

const orgRole = (orgId: ObjectId, name: string) => ({
	roleId: String(orgId),
	name,
	scopeType: "organization" as const,
	scopeId: String(orgId),
});

const insertUser = async (
	level: string,
	roles: Array<{
		roleId: string;
		name: string;
		scopeType?: "organization" | "unit";
		scopeId?: string;
	}> = [],
) => {
	seq++;
	return (await user.insertOne({
		doc: {
			first_name: `نام${seq}`,
			last_name: `خانوادگی${seq}`,
			mobile: `0916${String(70000000 + seq)}`,
			gender: "Male",
			level,
			is_active: true,
			roles,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
};

type AnalysisScope = {
	orgId: ObjectId;
	roadId: ObjectId;
	head: ObjectId;
	officer: ObjectId;
};

const freshAnalysisScope = async (label: string): Promise<AnalysisScope> => {
	seq++;
	const roadId = (await road.insertOne({
		doc: {
			name: `جاده ${label} ${seq}`,
			area: {
				type: "MultiLineString",
				coordinates: [[[51.4, 35.7], [51.5, 35.8]]],
			},
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;

	const orgId = (await organization.insertOne({
		doc: {
			code: `AN${RUN}-${seq}`,
			name: `سازمان ${label} ${RUN}`,
			description: "",
			is_active: true,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: { road: { _ids: roadId } },
		projection: { _id: 1 },
	}))!._id as ObjectId;

	const head = await insertUser("OrgHead", [orgRole(orgId, "OrgHead")]);
	const officer = await insertUser("Patrol", [orgRole(orgId, "Patrol")]);
	return { orgId, roadId, head, officer };
};

const seedAnalysisAccident = async (
	scope: AnalysisScope,
	extra: Record<string, unknown> = {},
	officerId?: ObjectId,
) => {
	seq++;
	return (await accident.insertOne({
		doc: {
			seri: seq,
			serial: seq,
			location: { type: "Point", coordinates: [51.4, 35.7] },
			date_of_accident: new Date("2026-11-19T09:00:00+03:30"),
			reported_at: new Date("2026-11-19T10:00:00+03:30"),
			dead_count: 0,
			has_witness: false,
			news_number: 0,
			officer: `افسر${seq}`,
			injured_count: 0,
			completion_date: new Date("2026-11-19T10:00:00+03:30"),
			sync_status: "synced",
			review_status: "approved",
			createdAt: new Date(),
			updatedAt: new Date(),
			...extra,
		} as never,
		relations: {
			organization: { _ids: scope.orgId },
			officer: { _ids: officerId ?? scope.officer },
			road: { _ids: scope.roadId },
		},
		projection: { _id: 1 },
	}))!._id as ObjectId;
};

const rel = (name: string) => ({ _id: new ObjectId(), name });

Deno.test("analysis population counts only approved and completed dated accidents", async () => {
	const scope = await freshAnalysisScope("جمعیت");
	await seedAnalysisAccident(scope);
	await seedAnalysisAccident(scope, { review_status: "completed" });
	await seedAnalysisAccident(scope, { review_status: "submitted" });
	await seedAnalysisAccident(scope, { review_status: "under_review" });
	await seedAnalysisAccident(scope, { review_status: "returned" });
	await seedAnalysisAccident(scope, { review_status: "rejected" });
	await seedAnalysisAccident(scope, { date_of_accident: null });

	seq++;
	await incident_report.insertOne({
		doc: {
			form_definition_id: new ObjectId(),
			form_title: `فرم ${RUN}`,
			form_icon: "road",
			serial: seq,
			report_id: `INC-${RUN}-${seq}`,
			reported_at: new Date("2026-11-19T10:00:00+03:30"),
			description: "شرح",
			sync_status: "synced",
			review_status: "approved",
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		relations: {
			organization: { _ids: scope.orgId },
			officer: { _ids: scope.officer },
			road: { _ids: scope.roadId },
		},
		projection: { _id: 1 },
	});

	const model = await analysisReport({ analysis: "holiday" }, scope.head);
	assertEquals(model.total, 2);
	assertEquals(model.empty, false);
	assertEquals(model.kpis[0], { label: "کل تصادفات", value: "۲" });
});

Deno.test("analysis scope authorises leaders and managers and refuses other levels", async () => {
	const scope = await freshAnalysisScope("دسترسی");
	await seedAnalysisAccident(scope);
	const other = await freshAnalysisScope("دسترسی-دیگر");
	await seedAnalysisAccident(other);

	const ghost = await insertUser("Ghost");
	const manager = await insertUser("Manager");
	const employee = await insertUser("Employee");

	const headModel = await analysisReport({ analysis: "holiday" }, scope.head);
	assertEquals(headModel.total, 1);

	const managerNarrowed = await analysisReport(
		{ analysis: "holiday", organizationId: scope.orgId.toString() },
		manager,
	);
	assertEquals(managerNarrowed.total, 1);

	const managerAll = await analysisReport({ analysis: "holiday" }, manager);
	assert(managerAll.total >= 2, "a manager without narrowing sees both orgs");

	const ghostModel = await analysisReport({ analysis: "holiday" }, ghost);
	assert(ghostModel.total >= 2, "a ghost sees the whole patrol population");

	await assertRejects(
		() => analysisReport({ analysis: "holiday" }, employee),
		Error,
		"شما اجازه مشاهده گزارش‌ها را ندارید",
	);
});

Deno.test("holiday analysis separates Fridays and manual holidays by Jalali month", async () => {
	const scope = await freshAnalysisScope("تعطیلات");
	// 2026-11-20 Friday (1405-08-29), 2026-11-19 Thursday (1405-08-28),
	// 2026-11-26 Thursday (1405-09-05) marked as a manual holiday.
	await seedAnalysisAccident(scope, {
		date_of_accident: new Date("2026-11-20T09:00:00+03:30"),
	});
	await seedAnalysisAccident(scope, {
		date_of_accident: new Date("2026-11-19T09:00:00+03:30"),
	});
	await seedAnalysisAccident(scope, {
		date_of_accident: new Date("2026-11-26T09:00:00+03:30"),
	});

	const model = await analysisReport(
		{ analysis: "holiday", holidays: ["2026-11-26"] },
		scope.head,
	);
	assertEquals(model.total, 3);
	assertEquals(model.kpis, [
		{ label: "کل تصادفات", value: "۳" },
		{ label: "تصادفات تعطیل", value: "۲" },
		{ label: "سهم تصادفات تعطیل", value: "۶۶.۷٪" },
		{ label: "تصادفات غیرتعطیل", value: "۱" },
	]);
	assertEquals(model.table.rows.length, 12);
	assertEquals(model.table.rows[7], ["آبان", "۱", "۱", "۲"]);
	assertEquals(model.table.rows[8], ["آذر", "۱", "۰", "۱"]);
	assertEquals(model.chart, {
		kind: "grouped-bar",
		categories: [...ANALYSIS_MONTHS],
		series: [
			{ name: "تعطیل", values: [0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0] },
			{ name: "غیرتعطیل", values: [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0] },
		],
	});

	await assertRejects(
		() =>
			analysisReport(
				{ analysis: "holiday", holidays: ["2026-11-31"] },
				scope.head,
			),
		Error,
		ANALYSIS_HOLIDAY_ERROR,
	);
});

Deno.test("hour analysis uses Tehran time for day and hour buckets", async () => {
	const scope = await freshAnalysisScope("ساعت");
	await seedAnalysisAccident(scope, {
		date_of_accident: new Date("2026-11-19T07:30:00+03:30"),
	}); // Thursday 07
	await seedAnalysisAccident(scope, {
		date_of_accident: new Date("2026-11-21T23:00:00+03:30"),
	}); // Saturday 23
	await seedAnalysisAccident(scope, {
		date_of_accident: new Date("2026-11-18T21:00:00Z"),
	}); // Tehran Thursday 00:30

	const model = await analysisReport({ analysis: "hour" }, scope.head);
	assertEquals(model.total, 3);
	const chart = model.chart;
	assertEquals(chart.kind, "heatmap");
	if (chart.kind === "heatmap") {
		assertEquals(chart.matrix[5][7], 1);
		assertEquals(chart.matrix[0][23], 1);
		assertEquals(chart.matrix[5][0], 1);
		assertEquals(chart.dayTotals[5], 2);
		assertEquals(chart.hourTotals[0], 1);
		assertEquals(chart.hourTotals[7], 1);
	}
	assertEquals(model.table.headers.length, 26);
	assertEquals(model.table.headers[1], "۰۰:۰۰");
	assertEquals(model.kpis[2], { label: "روز اوج", value: "پنجشنبه" });

	const sameDay = await analysisReport(
		{ analysis: "count", dateFrom: "2026-11-19", dateTo: "2026-11-19" },
		scope.head,
	);
	assertEquals(sameDay.total, 2);
});

Deno.test("collision analysis canonicalises aliases and the collision filter matches them", async () => {
	const scope = await freshAnalysisScope("برخورد");
	await seedAnalysisAccident(scope, {
		collision_type: rel("برخورد با وسیله پارک شده"),
	});
	await seedAnalysisAccident(scope, {
		collision_type: rel("برخورد با وسیله پارک‌شده"),
	});
	await seedAnalysisAccident(scope, { collision_type: rel("چند برخوردی") });
	await seedAnalysisAccident(scope, { collision_type: rel("ناموجود") });

	const model = await analysisReport({ analysis: "collision" }, scope.head);
	assertEquals(model.total, 4);
	const chart = model.chart;
	assertEquals(chart.kind, "hbar");
	if (chart.kind === "hbar") {
		const item = (label: string) =>
			chart.items.find((entry) => entry.label === label);
		assertEquals(item("برخورد با وسیله پارک‌شده")?.count, 2);
		assertEquals(item("چندبرخوردی")?.count, 1);
		assertEquals(item(ANALYSIS_OFF_LIST)?.count, 1);
		assertEquals(chart.items.length, 21);
	}

	const filtered = await analysisReport({
		analysis: "impact",
		collision: "برخورد با وسیله پارک‌شده",
		impact: "برخورد با وسیله پارک‌شده",
	}, scope.head);
	assertEquals(filtered.total, 2);
	assertEquals(filtered.kpis[1], { label: "تعداد نوع انتخابی", value: "۲" });

	const impactAll = await analysisReport({ analysis: "impact" }, scope.head);
	assertEquals(impactAll.total, 4);
	const offRows = impactAll.table.rows.filter((row) =>
		row[1] === ANALYSIS_OFF_LIST
	);
	assertEquals(offRows.length, 1);
	assertEquals(offRows[0][2], "۱");
});

Deno.test("severity and fatal analyses map aliases, off-list and zero denominators", async () => {
	const scope = await freshAnalysisScope("شدت");
	// آبان ۱۴۰۵
	await seedAnalysisAccident(scope, {
		type: rel("جرحی"),
		date_of_accident: new Date("2026-11-19T09:00:00+03:30"),
	});
	await seedAnalysisAccident(scope, {
		type: rel("خسارتی"),
		date_of_accident: new Date("2026-11-19T10:00:00+03:30"),
	});
	await seedAnalysisAccident(scope, {
		date_of_accident: new Date("2026-11-19T11:00:00+03:30"),
	});
	// آذر ۱۴۰۵
	await seedAnalysisAccident(scope, {
		type: rel("جرحی"),
		date_of_accident: new Date("2026-11-26T09:00:00+03:30"),
	});
	await seedAnalysisAccident(scope, {
		type: rel("فوتی"),
		date_of_accident: new Date("2026-11-26T10:00:00+03:30"),
	});
	// بهمن ۱۴۰۵ — دی ۱۴۰۵ (1405-10) stays empty between them.
	await seedAnalysisAccident(scope, {
		type: rel("فوتی"),
		date_of_accident: new Date("2027-01-25T09:00:00+03:30"),
	});

	const severity = await analysisReport({ analysis: "severity" }, scope.head);
	assertEquals(severity.total, 6);
	assertEquals(
		severity.chart.kind === "hbar"
			? severity.chart.items.map((item) => [item.label, item.count])
			: [],
		[
			["خسارتی", 1],
			["جرحی", 2],
			["فوتی در صحنه", 2],
			[ANALYSIS_OFF_LIST, 1],
		],
	);
	assertEquals(severity.kpis, [
		{ label: "کل تصادفات", value: "۶" },
		{ label: "خسارتی", value: "۱ · ۱۶.۷٪" },
		{ label: "جرحی", value: "۲ · ۳۳.۳٪" },
		{ label: "فوتی در صحنه", value: "۲ · ۳۳.۳٪" },
	]);

	const fatal = await analysisReport({ analysis: "fatal" }, scope.head);
	assertEquals(fatal.periods, 4);
	assertEquals(fatal.table.headers, [
		"دوره",
		"جرحی",
		"فوتی در صحنه",
		"شدید",
		"سهم فوتی از شدید",
	]);
	assertEquals(fatal.table.rows, [
		["آبان ۱۴۰۵", "۱", "۰", "۱", "۰.۰٪"],
		["آذر ۱۴۰۵", "۱", "۱", "۲", "۵۰.۰٪"],
		["دی ۱۴۰۵", "۰", "۰", "۰", "—"],
		["بهمن ۱۴۰۵", "۰", "۱", "۱", "۱۰۰.۰٪"],
	]);
	assertEquals(fatal.chart, {
		kind: "bar",
		categories: ["آبان ۱۴۰۵", "آذر ۱۴۰۵", "دی ۱۴۰۵", "بهمن ۱۴۰۵"],
		series: [{ name: "درصد فوتی از شدید", values: [0, 50, null, 100] }],
	});
	assertEquals(fatal.kpis, [
		{ label: "کل تصادفات", value: "۶" },
		{ label: "تصادفات شدید", value: "۴" },
		{ label: "فوتی در صحنه", value: "۲" },
		{ label: "سهم فوتی از شدید", value: "۵۰.۰٪" },
	]);

	const yearly = await analysisReport(
		{ analysis: "fatal", period: "year" },
		scope.head,
	);
	assertEquals(yearly.periods, 1);
	assertEquals(yearly.table.rows.length, 1);
	assertEquals(yearly.table.rows[0][4], "۵۰.۰٪");
});

Deno.test("night analysis counts lit and unlit nights and the lighting filter follows aliases", async () => {
	const scope = await freshAnalysisScope("شب");
	await seedAnalysisAccident(scope, {
		light_status: rel("شب با نور کافی"),
	});
	await seedAnalysisAccident(scope, {
		light_status: rel("شب با نور ناکافی"),
	});
	await seedAnalysisAccident(scope, { light_status: rel("روز") });
	await seedAnalysisAccident(scope, { light_status: rel("نامشخص") });

	const model = await analysisReport({ analysis: "night" }, scope.head);
	assertEquals(model.total, 4);
	assertEquals(model.table.rows, [
		["آبان ۱۴۰۵", "۱", "۱", "۲", "۴", "۵۰.۰٪"],
	]);
	assertEquals(model.chart, {
		kind: "grouped-bar",
		categories: ["آبان ۱۴۰۵"],
		series: [
			{ name: "شب با روشنایی", values: [1] },
			{ name: "شب بدون روشنایی", values: [1] },
		],
	});
	assertEquals(model.kpis, [
		{ label: "کل تصادفات", value: "۴" },
		{ label: "تصادفات شب", value: "۲" },
		{ label: "سهم شب از کل", value: "۵۰.۰٪" },
		{ label: "شب بدون روشنایی", value: "۱" },
	]);

	const filtered = await analysisReport(
		{ analysis: "night", lighting: "شب با روشنایی" },
		scope.head,
	);
	assertEquals(filtered.total, 1);
});

Deno.test("analysis filters narrow by type and number", async () => {
	const typeScope = await freshAnalysisScope("نوع");
	await seedAnalysisAccident(typeScope, {
		facility_damage_dtos: [{ damage_type: "x" }],
	});
	await seedAnalysisAccident(typeScope, { facility_damage_dtos: [] });
	const damageModel = await analysisReport(
		{ analysis: "holiday", type: "damage" },
		typeScope.head,
	);
	assertEquals(damageModel.total, 1);
	const crashModel = await analysisReport(
		{ analysis: "holiday", type: "crash" },
		typeScope.head,
	);
	assertEquals(crashModel.total, 1);

	const numberScope = await freshAnalysisScope("شماره");
	await seedAnalysisAccident(numberScope, { report_id: "REP-12-ی" });
	await seedAnalysisAccident(numberScope, { serial: 98765 });
	const byNumber = await analysisReport(
		{ analysis: "holiday", number: "۱۲-ي" },
		numberScope.head,
	);
	assertEquals(byNumber.total, 1);
	const bySerial = await analysisReport(
		{ analysis: "holiday", number: "98765" },
		numberScope.head,
	);
	assertEquals(bySerial.total, 1);
});

Deno.test("analysis filters narrow by occurrence and send local days and officer", async () => {
	const scope = await freshAnalysisScope("تاریخ");
	await seedAnalysisAccident(scope, {
		date_of_accident: new Date("2026-11-19T00:30:00+03:30"),
		reported_at: new Date("2026-11-18T23:00:00Z"),
	});
	await seedAnalysisAccident(scope, {
		date_of_accident: new Date("2026-11-19T23:59:00+03:30"),
		reported_at: new Date("2026-11-19T19:00:00Z"),
	});
	await seedAnalysisAccident(scope, {
		date_of_accident: new Date("2026-11-20T00:10:00+03:30"),
		reported_at: new Date("2026-11-20T10:00:00+03:30"),
	});

	const byDate = await analysisReport(
		{ analysis: "holiday", dateFrom: "2026-11-19", dateTo: "2026-11-19" },
		scope.head,
	);
	assertEquals(byDate.total, 2);
	const bySend = await analysisReport(
		{ analysis: "holiday", sendFrom: "2026-11-19", sendTo: "2026-11-19" },
		scope.head,
	);
	assertEquals(bySend.total, 2);

	const officerScope = await freshAnalysisScope("مأمور");
	const officerB = await insertUser("Patrol", [
		orgRole(officerScope.orgId, "Patrol"),
	]);
	await seedAnalysisAccident(officerScope);
	await seedAnalysisAccident(officerScope, {}, officerB);
	const byOfficer = await analysisReport(
		{
			analysis: "holiday",
			officerIds: [officerScope.officer.toString()],
		},
		officerScope.head,
	);
	assertEquals(byOfficer.total, 1);
});

Deno.test("analysis filters narrow by direction, weather, vehicle, cargo and status", async () => {
	const directionScope = await freshAnalysisScope("جهت");
	await seedAnalysisAccident(directionScope, {
		travel_direction: "اهواز به بندر امام",
	});
	await seedAnalysisAccident(directionScope, {
		dynamic_answers: [{
			question_key: "step.direction",
			value: "اهواز به بندر امام",
			model_name: "m",
		}],
	});
	await seedAnalysisAccident(directionScope, {
		travel_direction: "بندر امام به اهواز",
	});
	const byDirection = await analysisReport(
		{ analysis: "holiday", travelDirection: "WEST" },
		directionScope.head,
	);
	assertEquals(byDirection.total, 2);

	const weatherScope = await freshAnalysisScope("آب‌وهوا");
	await seedAnalysisAccident(weatherScope, {
		air_statuses: [rel("مه الود")],
	});
	await seedAnalysisAccident(weatherScope, { air_statuses: [rel("صاف")] });
	const byWeather = await analysisReport(
		{ analysis: "holiday", weather: "مه‌آلود" },
		weatherScope.head,
	);
	assertEquals(byWeather.total, 1);

	const vehicleScope = await freshAnalysisScope("وسیله");
	await seedAnalysisAccident(vehicleScope, {
		vehicle_dtos: [{ vehicle_type: rel("وانت") }],
	});
	await seedAnalysisAccident(vehicleScope, {
		dynamic_answers: [{
			question_key: "step.vehicleType",
			value: "وانت بار",
			model_name: "m",
		}],
	});
	await seedAnalysisAccident(vehicleScope, {
		vehicle_dtos: [{ vehicle_type: rel("سواری") }],
	});
	const byVehicle = await analysisReport(
		{ analysis: "holiday", vehicle: "وانت بار" },
		vehicleScope.head,
	);
	assertEquals(byVehicle.total, 2);

	const cargoScope = await freshAnalysisScope("بار");
	await seedAnalysisAccident(cargoScope, {
		dynamic_answers: [{
			question_key: "step.cargo",
			value: "مواد خطرناک",
			model_name: "m",
		}],
		vehicle_dtos: [{ vehicle_type: rel("وانت") }],
	});
	await seedAnalysisAccident(cargoScope, {
		dynamic_answers: [{
			question_key: "step.cargo",
			value: "مواد خطرناک",
			model_name: "m",
		}],
		vehicle_dtos: [{ vehicle_type: rel("سواری") }],
	});
	const byCargo = await analysisReport(
		{ analysis: "holiday", cargo: "مواد خطرناک" },
		cargoScope.head,
	);
	assertEquals(byCargo.total, 1);

	const statusScope = await freshAnalysisScope("وضعیت");
	await seedAnalysisAccident(statusScope);
	await seedAnalysisAccident(statusScope, { review_status: "completed" });
	const completed = await analysisReport(
		{ analysis: "holiday", status: "completed" },
		statusScope.head,
	);
	assertEquals(completed.total, 1);
	const approved = await analysisReport(
		{ analysis: "holiday", status: "approved" },
		statusScope.head,
	);
	assertEquals(approved.total, 1);
});

Deno.test("temporal periods span the base bounds even when filters narrow or match nothing", async () => {
	const scope = await freshAnalysisScope("دوره");
	await seedAnalysisAccident(scope, {
		date_of_accident: new Date("2026-11-19T09:00:00+03:30"),
		type: rel("جرحی"),
	});
	await seedAnalysisAccident(scope, {
		date_of_accident: new Date("2026-11-26T09:00:00+03:30"),
		type: rel("خسارتی"),
	});

	const narrowed = await analysisReport(
		{ analysis: "count", severity: "جرحی" },
		scope.head,
	);
	assertEquals(narrowed.total, 1);
	assertEquals(narrowed.periods, 2);
	assertEquals(narrowed.chart.kind, "bar");
	if (narrowed.chart.kind === "bar") {
		assertEquals(narrowed.chart.series[0].values, [1, 0]);
	}

	const empty = await analysisReport(
		{ analysis: "count", severity: "فوتی در صحنه" },
		scope.head,
	);
	assertEquals(empty.empty, true);
	assertEquals(empty.total, 0);
	assertEquals(empty.periods, 2);
	assertEquals(empty.chart.kind, "bar");
	if (empty.chart.kind === "bar") {
		assertEquals(empty.chart.series[0].values, [0, 0]);
	}

	await assertRejects(
		() =>
			analysisReport(
				{
					analysis: "count",
					dateFrom: "2026-11-26",
					dateTo: "2026-11-19",
				},
				scope.head,
			),
		Error,
		ANALYSIS_RANGE_ERROR,
	);
});

Deno.test("every analysis returns the specified table headers and first-row shape", async () => {
	const scope = await freshAnalysisScope("جدول");
	await seedAnalysisAccident(scope, {
		type: rel("جرحی"),
		collision_type: rel("واژگونی و سقوط"),
		light_status: rel("شب با نور کافی"),
	});

	const holiday = await analysisReport({ analysis: "holiday" }, scope.head);
	assertEquals(holiday.table.headers, ["ماه", "تعطیل", "غیرتعطیل", "مجموع"]);
	assertEquals(holiday.table.rows.length, 12);
	assertEquals(holiday.table.rows[7], ["آبان", "۰", "۱", "۱"]);

	const hour = await analysisReport({ analysis: "hour" }, scope.head);
	assertEquals(hour.table.headers.length, 26);
	assertEquals(hour.table.headers[0], "روز هفته");
	assertEquals(hour.table.headers[1], "۰۰:۰۰");
	assertEquals(hour.table.headers[24], "۲۳:۰۰");
	assertEquals(hour.table.headers[25], "مجموع");
	assertEquals(hour.table.rows[5][0], "پنجشنبه");
	assertEquals(hour.table.rows[5][10], "۱"); // 09:00 slot (index 1 + hour)

	const collision = await analysisReport(
		{ analysis: "collision" },
		scope.head,
	);
	assertEquals(collision.table.headers, ["عنوان", "تعداد", "سهم از کل"]);
	assertEquals(collision.table.rows.length, 20);
	const collisionRow = collision.table.rows.find((row) =>
		row[0] === "واژگونی و سقوط"
	);
	assertEquals(collisionRow, ["واژگونی و سقوط", "۱", "۱۰۰.۰٪"]);

	const severity = await analysisReport({ analysis: "severity" }, scope.head);
	assertEquals(severity.table.headers, ["عنوان", "تعداد", "سهم از کل"]);
	assertEquals(severity.table.rows[1], ["جرحی", "۱", "۱۰۰.۰٪"]);

	const count = await analysisReport({ analysis: "count" }, scope.head);
	assertEquals(count.table.headers, ["دوره", "شمار تصادفات"]);
	assertEquals(count.table.rows, [["آبان ۱۴۰۵", "۱"]]);

	const night = await analysisReport({ analysis: "night" }, scope.head);
	assertEquals(night.table.headers, [
		"دوره",
		"شب با روشنایی",
		"شب بدون روشنایی",
		"کل شب",
		"کل تصادفات",
		"سهم شب",
	]);
	assertEquals(night.table.rows[0][0], "آبان ۱۴۰۵");

	const impactAll = await analysisReport({ analysis: "impact" }, scope.head);
	assertEquals(impactAll.table.headers, [
		"دوره",
		"نوع برخورد",
		"تعداد",
		"سهم از کل",
	]);
	assertEquals(impactAll.table.rows.length, 20);

	const impactSingle = await analysisReport(
		{ analysis: "impact", impact: "واژگونی و سقوط" },
		scope.head,
	);
	assertEquals(impactSingle.table.rows, [
		["آبان ۱۴۰۵", "واژگونی و سقوط", "۱", "۱۰۰.۰٪"],
	]);
	assertEquals(impactSingle.chart.kind, "bar");
});

Deno.test("cleanup analysis database", async () => {
	const client = await new MongoClient(
		Deno.env.get("MONGO_URI") || "mongodb://127.0.0.1:27017/",
	).connect();
	const db = client.db(Deno.env.get("DB_NAME") ?? "nejat_patrol_ops_test");
	for (const collection of await db.listCollections().toArray()) {
		await db.collection(collection.name).drop();
	}
	await client.close();
});
