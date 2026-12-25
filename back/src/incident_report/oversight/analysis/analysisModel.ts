import moment from "npm:jalali-moment";
import {
	ANALYSIS_COLLISIONS,
	ANALYSIS_DAYS,
	ANALYSIS_MONTHS,
	ANALYSIS_NIGHT_LIT,
	ANALYSIS_NIGHT_UNLIT,
	ANALYSIS_OFF_LIST,
	ANALYSIS_SEVERITY,
	type AnalysisKey,
	canonicalCollision,
	canonicalLighting,
	canonicalSeverity,
} from "./analysisConstants.ts";
import {
	type AnalysisPeriodUnit,
	type AnalysisRequestFilters,
	isIsoCivilDate,
} from "./analysisFilters.ts";

export type AnalysisPeriod = {
	key: string;
	label: string;
	startIso: string;
	endIso: string;
};

export type AnalysisSeries = {
	name: string;
	values: Array<number | null>;
};

export type AnalysisChart =
	| {
		kind: "grouped-bar" | "bar" | "stacked-bar";
		categories: string[];
		series: AnalysisSeries[];
	}
	| {
		kind: "heatmap";
		days: string[];
		hours: number[];
		matrix: number[][];
		hourTotals: number[];
		dayTotals: number[];
	}
	| {
		kind: "hbar";
		items: Array<{ label: string; count: number; share: number | null }>;
	};

export type AnalysisKpi = {
	label: string;
	value: string;
};

export type AnalysisTable = {
	headers: string[];
	rows: Array<Array<string | number>>;
};

export type AnalysisModel = {
	analysis: AnalysisKey;
	total: number;
	empty: boolean;
	kpis: AnalysisKpi[];
	table: AnalysisTable;
	chart: AnalysisChart;
	periods: number;
};

export type AnalysisGroupRow = {
	_id?: unknown;
	n?: number;
};

type BuiltModel = {
	kpis: AnalysisKpi[];
	table: AnalysisTable;
	chart: AnalysisChart;
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const MAX_PERIODS = 5000;

const toPersianDigits = (value: string): string =>
	value.replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]);

const pad2 = (value: number): string => String(value).padStart(2, "0");

const round1 = (value: number): number => Number(value.toFixed(1));

const fmt1 = (value: number): string => toPersianDigits(value.toFixed(1));

const kpi = (label: string, value: string): AnalysisKpi => ({ label, value });

const sum = (values: number[]): number =>
	values.reduce((total, value) => total + value, 0);

export const formatAnalysisCount = (value: number): string =>
	value.toLocaleString("fa-IR");

export const formatAnalysisPercent = (
	numerator: number,
	denominator: number,
): string => {
	if (denominator === 0) return "—";
	return `${toPersianDigits((numerator * 100 / denominator).toFixed(1))}٪`;
};

export const periodKeyForCivilDate = (
	period: AnalysisPeriodUnit,
	iso: string,
): string => {
	const parsed = moment(iso, "YYYY-MM-DD");
	const jy = parsed.jYear();
	const jm = parsed.jMonth() + 1;
	return period === "year" ? `${jy}` : `${jy}-${pad2(jm)}`;
};

export const buildAnalysisPeriods = (
	period: AnalysisPeriodUnit,
	bounds: { startIso?: string; endIso?: string },
): AnalysisPeriod[] => {
	const { startIso, endIso } = bounds;
	if (!isIsoCivilDate(startIso) || !isIsoCivilDate(endIso)) return [];
	if (startIso > endIso) return [];

	const start = moment(startIso, "YYYY-MM-DD");
	const end = moment(endIso, "YYYY-MM-DD");
	const startYear = start.jYear();
	const endYear = end.jYear();
	const startMonth = period === "year" ? 1 : start.jMonth() + 1;
	const endMonth = period === "year" ? 1 : end.jMonth() + 1;

	let jy = startYear;
	let jm = startMonth;
	if (jy > endYear || (jy === endYear && jm > endMonth)) return [];

	const periods: AnalysisPeriod[] = [];
	while (
		periods.length < MAX_PERIODS &&
		(jy < endYear || (jy === endYear && jm <= endMonth))
	) {
		if (period === "year") {
			const start = moment(`${jy}/01/01`, "jYYYY/jMM/jDD");
			periods.push({
				key: `${jy}`,
				label: toPersianDigits(`${jy}`),
				startIso: start.format("YYYY-MM-DD"),
				endIso: start.endOf("jYear").format("YYYY-MM-DD"),
			});
			jy += 1;
		} else {
			const start = moment(`${jy}/${jm}/1`, "jYYYY/jMM/jDD");
			periods.push({
				key: `${jy}-${pad2(jm)}`,
				label: `${ANALYSIS_MONTHS[jm - 1]} ${toPersianDigits(`${jy}`)}`,
				startIso: start.format("YYYY-MM-DD"),
				endIso: start.endOf("jMonth").format("YYYY-MM-DD"),
			});
			jm += 1;
			if (jm > 12) {
				jm = 1;
				jy += 1;
			}
		}
	}
	return periods;
};

const record = (value: unknown): Record<string, unknown> =>
	value && typeof value === "object" ? value as Record<string, unknown> : {};

const countOf = (row: AnalysisGroupRow): number => {
	const value = Number(row.n ?? 0);
	return Number.isFinite(value) ? value : 0;
};

const periodIndexer = (
	period: AnalysisPeriodUnit,
	periods: AnalysisPeriod[],
): (date: unknown) => number => {
	const index = new Map<string, number>();
	periods.forEach((item, position) => index.set(item.key, position));
	return (date: unknown): number => {
		if (typeof date !== "string" || !isIsoCivilDate(date)) return -1;
		return index.get(periodKeyForCivilDate(period, date)) ?? -1;
	};
};

const buildHoliday = (
	total: number,
	groups: AnalysisGroupRow[],
	holidays: string[],
): BuiltModel => {
	const holidaySet = new Set(holidays ?? []);
	const holiday = new Array<number>(12).fill(0);
	const regular = new Array<number>(12).fill(0);

	for (const row of groups) {
		if (typeof row._id !== "string" || !isIsoCivilDate(row._id)) continue;
		const date = row._id;
		const parsed = moment(date, "YYYY-MM-DD");
		const monthIndex = parsed.jMonth();
		if (monthIndex < 0 || monthIndex > 11) continue;
		const isHoliday = parsed.day() === 5 || holidaySet.has(date);
		const count = countOf(row);
		if (isHoliday) holiday[monthIndex] += count;
		else regular[monthIndex] += count;
	}

	const holidayCount = sum(holiday);
	const regularCount = total - holidayCount;
	const rows = ANALYSIS_MONTHS.map((label, monthIndex) => [
		label,
		formatAnalysisCount(holiday[monthIndex]),
		formatAnalysisCount(regular[monthIndex]),
		formatAnalysisCount(holiday[monthIndex] + regular[monthIndex]),
	]);

	return {
		kpis: [
			kpi("کل تصادفات", formatAnalysisCount(total)),
			kpi("تصادفات تعطیل", formatAnalysisCount(holidayCount)),
			kpi(
				"سهم تصادفات تعطیل",
				formatAnalysisPercent(holidayCount, total),
			),
			kpi("تصادفات غیرتعطیل", formatAnalysisCount(regularCount)),
		],
		table: {
			headers: ["ماه", "تعطیل", "غیرتعطیل", "مجموع"],
			rows,
		},
		chart: {
			kind: "grouped-bar",
			categories: [...ANALYSIS_MONTHS],
			series: [
				{ name: "تعطیل", values: holiday },
				{ name: "غیرتعطیل", values: regular },
			],
		},
	};
};

const buildHour = (
	total: number,
	groups: AnalysisGroupRow[],
): BuiltModel => {
	const matrix = Array.from(
		{ length: 7 },
		() => new Array<number>(24).fill(0),
	);
	for (const row of groups) {
		const id = record(row._id);
		const dayRaw = Number(id.day);
		const hourRaw = Number(id.hour);
		if (!Number.isFinite(dayRaw) || !Number.isFinite(hourRaw)) continue;
		const dayIndex = ((Math.trunc(dayRaw) % 7) + 7) % 7;
		const hour = Math.min(23, Math.max(0, Math.trunc(hourRaw)));
		matrix[dayIndex][hour] += countOf(row);
	}

	const hourTotals = Array.from(
		{ length: 24 },
		(_, hour) => sum(matrix.map((row) => row[hour])),
	);
	const dayTotals = matrix.map((row) => sum(row));
	const maxHourTotal = Math.max(...hourTotals);
	const peakHour = hourTotals.indexOf(maxHourTotal);
	const maxDayTotal = Math.max(...dayTotals);
	const peakDay = dayTotals.indexOf(maxDayTotal);
	const hourLabels = Array.from(
		{ length: 24 },
		(_, hour) => `${toPersianDigits(pad2(hour))}:۰۰`,
	);
	const rows = ANALYSIS_DAYS.map((dayLabel, dayIndex) => [
		dayLabel,
		...matrix[dayIndex].map((value) => formatAnalysisCount(value)),
		formatAnalysisCount(dayTotals[dayIndex]),
	]);

	return {
		kpis: [
			kpi("کل تصادفات", formatAnalysisCount(total)),
			kpi(
				"ساعت اوج",
				total ? `${toPersianDigits(pad2(peakHour))}:۰۰` : "—",
			),
			kpi("روز اوج", total ? ANALYSIS_DAYS[peakDay] : "—"),
			kpi(
				"بیشترین تعداد در یک ساعت",
				formatAnalysisCount(maxHourTotal),
			),
		],
		table: {
			headers: ["روز هفته", ...hourLabels, "مجموع"],
			rows,
		},
		chart: {
			kind: "heatmap",
			days: [...ANALYSIS_DAYS],
			hours: Array.from({ length: 24 }, (_, hour) => hour),
			matrix,
			hourTotals,
			dayTotals,
		},
	};
};

type CategoryModelInput = {
	total: number;
	groups: AnalysisGroupRow[];
	options: readonly string[];
	canonical: (raw: unknown) => string | null;
	withMost: boolean;
};

const buildCategory = ({
	total,
	groups,
	options,
	canonical,
	withMost,
}: CategoryModelInput): BuiltModel => {
	const counts = new Map<string, number>();
	for (const option of options) counts.set(option, 0);
	let offList = 0;
	for (const row of groups) {
		const count = countOf(row);
		const canonicalLabel = canonical(row._id);
		if (canonicalLabel && counts.has(canonicalLabel)) {
			counts.set(
				canonicalLabel,
				(counts.get(canonicalLabel) ?? 0) + count,
			);
		} else {
			offList += count;
		}
	}

	const items = options.map((label) => ({
		label,
		count: counts.get(label) ?? 0,
	}));
	if (offList > 0) items.push({ label: ANALYSIS_OFF_LIST, count: offList });

	const rows = items.map((item) => [
		item.label,
		formatAnalysisCount(item.count),
		formatAnalysisPercent(item.count, total),
	]);
	const chart: AnalysisChart = {
		kind: "hbar",
		items: items.map((item) => ({
			label: item.label,
			count: item.count,
			share: total ? round1(item.count * 100 / total) : null,
		})),
	};

	let kpis: AnalysisKpi[];
	if (withMost) {
		let most = items[0] ?? { label: "", count: 0 };
		for (const item of items) {
			if (item.count > most.count) most = item;
		}
		kpis = [
			kpi("کل تصادفات", formatAnalysisCount(total)),
			kpi("نوع برخورد غالب", total ? most.label : "—"),
			kpi("تعداد نوع غالب", formatAnalysisCount(most.count)),
			kpi(
				"سهم نوع غالب",
				formatAnalysisPercent(most.count, total),
			),
		];
	} else {
		kpis = [kpi("کل تصادفات", formatAnalysisCount(total))];
		for (const option of options) {
			const count = counts.get(option) ?? 0;
			kpis.push(
				kpi(
					option,
					`${formatAnalysisCount(count)} · ${
						formatAnalysisPercent(count, total)
					}`,
				),
			);
		}
	}

	return {
		kpis,
		table: {
			headers: ["عنوان", "تعداد", "سهم از کل"],
			rows,
		},
		chart,
	};
};

const buildCount = (
	total: number,
	groups: AnalysisGroupRow[],
	filters: AnalysisRequestFilters,
	periods: AnalysisPeriod[],
): BuiltModel => {
	const indexFor = periodIndexer(filters.period, periods);
	const counts = new Array<number>(periods.length).fill(0);
	for (const row of groups) {
		const index = indexFor(row._id);
		if (index >= 0) counts[index] += countOf(row);
	}
	const maxCount = counts.length ? Math.max(...counts) : 0;
	const average = periods.length ? fmt1(total / periods.length) : "—";

	return {
		kpis: [
			kpi("کل تصادفات", formatAnalysisCount(total)),
			kpi("تعداد دوره‌ها", formatAnalysisCount(periods.length)),
			kpi("بیشترین تعداد در دوره", formatAnalysisCount(maxCount)),
			kpi("میانگین در دوره", average),
		],
		table: {
			headers: ["دوره", "شمار تصادفات"],
			rows: periods.map((period, index) => [
				period.label,
				formatAnalysisCount(counts[index]),
			]),
		},
		chart: {
			kind: "bar",
			categories: periods.map((period) => period.label),
			series: [{ name: "تعداد تصادف", values: counts }],
		},
	};
};

const buildFatal = (
	total: number,
	groups: AnalysisGroupRow[],
	filters: AnalysisRequestFilters,
	periods: AnalysisPeriod[],
): BuiltModel => {
	const indexFor = periodIndexer(filters.period, periods);
	const injured = new Array<number>(periods.length).fill(0);
	const fatal = new Array<number>(periods.length).fill(0);
	let overallInjured = 0;
	let overallFatal = 0;

	for (const row of groups) {
		const id = record(row._id);
		const severity = canonicalSeverity(id.severity);
		const count = countOf(row);
		const isInjured = severity === ANALYSIS_SEVERITY[1];
		const isFatal = severity === ANALYSIS_SEVERITY[2];
		if (isInjured) overallInjured += count;
		else if (isFatal) overallFatal += count;
		const index = indexFor(id.date);
		if (index < 0) continue;
		if (isInjured) injured[index] += count;
		else if (isFatal) fatal[index] += count;
	}

	const overallSevere = overallInjured + overallFatal;
	const rows = periods.map((period, index) => {
		const severe = injured[index] + fatal[index];
		return [
			period.label,
			formatAnalysisCount(injured[index]),
			formatAnalysisCount(fatal[index]),
			formatAnalysisCount(severe),
			formatAnalysisPercent(fatal[index], severe),
		];
	});
	const values = periods.map((_, index) => {
		const severe = injured[index] + fatal[index];
		return severe ? round1(fatal[index] * 100 / severe) : null;
	});

	return {
		kpis: [
			kpi("کل تصادفات", formatAnalysisCount(total)),
			kpi("تصادفات شدید", formatAnalysisCount(overallSevere)),
			kpi("فوتی در صحنه", formatAnalysisCount(overallFatal)),
			kpi(
				"سهم فوتی از شدید",
				formatAnalysisPercent(overallFatal, overallSevere),
			),
		],
		table: {
			headers: [
				"دوره",
				"جرحی",
				"فوتی در صحنه",
				"شدید",
				"سهم فوتی از شدید",
			],
			rows,
		},
		chart: {
			kind: "bar",
			categories: periods.map((period) => period.label),
			series: [{ name: "درصد فوتی از شدید", values }],
		},
	};
};

const buildNight = (
	total: number,
	groups: AnalysisGroupRow[],
	filters: AnalysisRequestFilters,
	periods: AnalysisPeriod[],
): BuiltModel => {
	const indexFor = periodIndexer(filters.period, periods);
	const litCounts = new Array<number>(periods.length).fill(0);
	const unlitCounts = new Array<number>(periods.length).fill(0);
	const periodTotals = new Array<number>(periods.length).fill(0);
	let nightTotal = 0;
	let unlitTotal = 0;

	for (const row of groups) {
		const id = record(row._id);
		const light = canonicalLighting(id.light);
		const count = countOf(row);
		const isLit = light === ANALYSIS_NIGHT_LIT;
		const isUnlit = light === ANALYSIS_NIGHT_UNLIT;
		if (isLit) nightTotal += count;
		else if (isUnlit) {
			nightTotal += count;
			unlitTotal += count;
		}
		const index = indexFor(id.date);
		if (index < 0) continue;
		periodTotals[index] += count;
		if (isLit) litCounts[index] += count;
		else if (isUnlit) unlitCounts[index] += count;
	}

	const rows = periods.map((period, index) => {
		const night = litCounts[index] + unlitCounts[index];
		return [
			period.label,
			formatAnalysisCount(litCounts[index]),
			formatAnalysisCount(unlitCounts[index]),
			formatAnalysisCount(night),
			formatAnalysisCount(periodTotals[index]),
			formatAnalysisPercent(night, periodTotals[index]),
		];
	});

	return {
		kpis: [
			kpi("کل تصادفات", formatAnalysisCount(total)),
			kpi("تصادفات شب", formatAnalysisCount(nightTotal)),
			kpi(
				"سهم شب از کل",
				formatAnalysisPercent(nightTotal, total),
			),
			kpi("شب بدون روشنایی", formatAnalysisCount(unlitTotal)),
		],
		table: {
			headers: [
				"دوره",
				"شب با روشنایی",
				"شب بدون روشنایی",
				"کل شب",
				"کل تصادفات",
				"سهم شب",
			],
			rows,
		},
		chart: {
			kind: "grouped-bar",
			categories: periods.map((period) => period.label),
			series: [
				{ name: "شب با روشنایی", values: litCounts },
				{ name: "شب بدون روشنایی", values: unlitCounts },
			],
		},
	};
};

const buildImpact = (
	total: number,
	groups: AnalysisGroupRow[],
	filters: AnalysisRequestFilters,
	periods: AnalysisPeriod[],
): BuiltModel => {
	const options = [...ANALYSIS_COLLISIONS];
	const optionIndex = new Map<string, number>();
	options.forEach((option, index) => optionIndex.set(option, index));
	const offListIndex = options.length;
	const columns = offListIndex + 1;
	const labels = [...options, ANALYSIS_OFF_LIST];
	const matrix = Array.from(
		{ length: periods.length },
		() => new Array<number>(columns).fill(0),
	);
	const periodTotals = new Array<number>(periods.length).fill(0);
	const indexFor = periodIndexer(filters.period, periods);
	let hasOffList = false;

	for (const row of groups) {
		const id = record(row._id);
		const canonical = canonicalCollision(id.collision);
		if (canonical === null) hasOffList = true;
		const column = canonical === null
			? offListIndex
			: optionIndex.get(canonical) ?? offListIndex;
		const count = countOf(row);
		const periodIndex = indexFor(id.date);
		if (periodIndex < 0) continue;
		periodTotals[periodIndex] += count;
		matrix[periodIndex][column] += count;
	}

	const allMode = filters.impact === "all";
	const rows: Array<Array<string | number>> = [];
	if (allMode) {
		for (
			let periodIndex = 0;
			periodIndex < periods.length;
			periodIndex++
		) {
			const period = periods[periodIndex];
			const periodTotal = periodTotals[periodIndex];
			const lastColumn = hasOffList ? offListIndex : offListIndex - 1;
			for (let column = 0; column <= lastColumn; column++) {
				const count = matrix[periodIndex][column];
				rows.push([
					period.label,
					labels[column],
					formatAnalysisCount(count),
					formatAnalysisPercent(count, periodTotal),
				]);
			}
		}
	} else {
		const selected = filters.impact;
		const column = optionIndex.get(selected) ?? offListIndex;
		for (
			let periodIndex = 0;
			periodIndex < periods.length;
			periodIndex++
		) {
			const period = periods[periodIndex];
			const count = matrix[periodIndex][column];
			rows.push([
				period.label,
				selected,
				formatAnalysisCount(count),
				formatAnalysisPercent(count, periodTotals[periodIndex]),
			]);
		}
	}

	let chart: AnalysisChart;
	if (allMode) {
		const series: AnalysisSeries[] = [];
		const columnTotals = Array.from(
			{ length: columns },
			(_, column) => sum(matrix.map((row) => row[column])),
		);
		for (let column = 0; column < columns; column++) {
			if (columnTotals[column] <= 0) continue;
			series.push({
				name: labels[column],
				values: periods.map((_, periodIndex) =>
					matrix[periodIndex][column]
				),
			});
		}
		chart = {
			kind: "stacked-bar",
			categories: periods.map((period) => period.label),
			series,
		};
	} else {
		const selected = filters.impact;
		const column = optionIndex.get(selected) ?? offListIndex;
		chart = {
			kind: "bar",
			categories: periods.map((period) => period.label),
			series: [{
				name: selected,
				values: periods.map((_, periodIndex) =>
					matrix[periodIndex][column]
				),
			}],
		};
	}

	const pickedCount = allMode
		? total
		: sum(periods.map((_, periodIndex) =>
			matrix[periodIndex][optionIndex.get(filters.impact) ?? offListIndex]
		));

	return {
		kpis: [
			kpi("کل تصادفات", formatAnalysisCount(total)),
			kpi("تعداد نوع انتخابی", formatAnalysisCount(pickedCount)),
			kpi("سهم از کل", formatAnalysisPercent(pickedCount, total)),
			kpi("تعداد دوره‌ها", formatAnalysisCount(periods.length)),
		],
		table: {
			headers: ["دوره", "نوع برخورد", "تعداد", "سهم از کل"],
			rows,
		},
		chart,
	};
};

export const buildAnalysisModel = (
	input: {
		filters: AnalysisRequestFilters;
		total: number;
		groups: AnalysisGroupRow[];
		periods: AnalysisPeriod[];
	},
): AnalysisModel => {
	const { filters } = input;
	const totalValue = Number(input.total ?? 0);
	const total = Number.isFinite(totalValue) ? totalValue : 0;
	const groups = input.groups ?? [];
	const periods = input.periods ?? [];

	let built: BuiltModel;
	let periodCount = 0;
	switch (filters.analysis) {
		case "holiday":
			built = buildHoliday(total, groups, filters.holidays);
			break;
		case "hour":
			built = buildHour(total, groups);
			break;
		case "collision":
			built = buildCategory({
				total,
				groups,
				options: ANALYSIS_COLLISIONS,
				canonical: canonicalCollision,
				withMost: true,
			});
			break;
		case "severity":
			built = buildCategory({
				total,
				groups,
				options: ANALYSIS_SEVERITY,
				canonical: canonicalSeverity,
				withMost: false,
			});
			break;
		case "count":
			built = buildCount(total, groups, filters, periods);
			periodCount = periods.length;
			break;
		case "fatal":
			built = buildFatal(total, groups, filters, periods);
			periodCount = periods.length;
			break;
		case "night":
			built = buildNight(total, groups, filters, periods);
			periodCount = periods.length;
			break;
		case "impact":
			built = buildImpact(total, groups, filters, periods);
			periodCount = periods.length;
			break;
		default: {
			const impossible: never = filters.analysis;
			throw new Error(String(impossible));
		}
	}

	return {
		analysis: filters.analysis,
		total,
		empty: total === 0,
		kpis: built.kpis,
		table: built.table,
		chart: built.chart,
		periods: periodCount,
	};
};
