export type PlateKind =
	| "national"
	| "motorcycle"
	| "free_zone_permanent"
	| "free_zone_temporary"
	| "temporary_special"
	| "unavailable";

export type PlatePartSpec = {
	key: string;
	label: string;
	digits?: number;
	select?: readonly string[];
};

export const PLATE_KIND_LABELS: Record<PlateKind, string> = {
	national: "ملی",
	motorcycle: "موتورسیکلت",
	free_zone_permanent: "منطقه آزاد دائمی",
	free_zone_temporary: "منطقه آزاد موقت",
	temporary_special: "گذر موقت / خاص",
	unavailable: "فاقد پلاک / نامشخص",
};

export const NATIONAL_LETTERS: readonly string[] = [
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
];

export const PLATE_PART_SPECS: Record<
	PlateKind,
	readonly PlatePartSpec[]
> = {
	national: [
		{ key: "prefix", label: "دو رقم", digits: 2 },
		{ key: "letter", label: "حرف", select: NATIONAL_LETTERS },
		{ key: "serial", label: "سه رقم", digits: 3 },
		{ key: "iran", label: "ایران", digits: 2 },
	],
	motorcycle: [
		{ key: "top", label: "سه رقم ردیف بالا", digits: 3 },
		{ key: "bottom", label: "پنج رقم ردیف پایین", digits: 5 },
	],
	free_zone_permanent: [
		{ key: "main", label: "شماره اصلی پنج‌رقمی", digits: 5 },
		{ key: "code", label: "کد سمت راست دو رقمی", digits: 2 },
	],
	free_zone_temporary: [
		{ key: "top", label: "شماره اصلی، پنج رقم", digits: 5 },
		{ key: "part1", label: "کد بالای سمت راست، دو رقم", digits: 2 },
		{ key: "bottom", label: "کد پایین سمت راست، چهار رقم", digits: 4 },
	],
	temporary_special: [
		{ key: "prefix", label: "شماره اول، دو رقم", digits: 2 },
		{ key: "serial", label: "شماره دوم، سه رقم", digits: 3 },
		{ key: "top_code", label: "کد بالای سمت راست، دو رقم", digits: 2 },
		{ key: "lower_first", label: "بخش اول کد پایین، دو رقم", digits: 2 },
		{
			key: "lower_second",
			label: "بخش دوم کد پایین، یک یا دو رقم",
			digits: 2,
		},
	],
	unavailable: [],
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const LATIN_DIGITS = "0123456789";

const digitToAscii = (char: string): string | undefined => {
	const persianIndex = PERSIAN_DIGITS.indexOf(char);
	if (persianIndex !== -1) return LATIN_DIGITS[persianIndex];
	const arabicIndex = ARABIC_DIGITS.indexOf(char);
	if (arabicIndex !== -1) return LATIN_DIGITS[arabicIndex];
	const latinIndex = LATIN_DIGITS.indexOf(char);
	if (latinIndex !== -1) return LATIN_DIGITS[latinIndex];
	return undefined;
};

export function normalizePlateDigits(value: string): string {
	let result = "";
	for (const char of value ?? "") {
		const digit = digitToAscii(char);
		if (digit !== undefined) result += digit;
	}
	return result;
}

const normalizeDigitChars = (value: string): string => {
	let result = "";
	for (const char of value ?? "") {
		result += digitToAscii(char) ?? char;
	}
	return result;
};

const toPersianDigits = (value: string): string => {
	let result = "";
	for (const char of normalizeDigitChars(value)) {
		const index = LATIN_DIGITS.indexOf(char);
		result += index === -1 ? char : PERSIAN_DIGITS[index];
	}
	return result;
};

const normalizeLetterText = (value: string): string =>
	value.trim().replace(/ي/g, "ی").replace(/ك/g, "ک");

export function normalizePlatePart(
	spec: PlatePartSpec,
	value: string,
): string {
	const raw = (value ?? "").trim();
	if (spec.select) {
		const candidate = normalizeLetterText(raw);
		if (!candidate) return "";
		const match = spec.select.find((item) =>
			normalizeLetterText(item).toUpperCase() === candidate.toUpperCase()
		);
		return match ?? "";
	}
	if (spec.digits !== undefined) {
		return normalizePlateDigits(raw).slice(0, spec.digits);
	}
	return raw;
}

export function plateKindFromPlaqueTypeName(
	name?: string,
): PlateKind | undefined {
	if (!name) return undefined;
	const cleaned = normalizeLetterText(name).replace(/\s+/g, " ");
	for (const [kind, label] of Object.entries(PLATE_KIND_LABELS)) {
		if (normalizeLetterText(label).replace(/\s+/g, " ") === cleaned) {
			return kind as PlateKind;
		}
	}
	const lower = cleaned.toLowerCase();
	for (const kind of Object.keys(PLATE_KIND_LABELS) as PlateKind[]) {
		if (kind === lower) return kind;
	}
	return undefined;
}

export function plaqueTypeNameForKind(kind: PlateKind): string {
	return PLATE_KIND_LABELS[kind];
}

export function platePartsToTuple(parts: string[]): [string, string, string] {
	const clean = (parts ?? []).map((part) => (part ?? "").trim());
	const first = clean[0] ?? "";
	const second = clean[1] ?? "";
	const tail = clean.slice(2).filter(Boolean);
	let third = tail.join(" ");
	if (clean.length === 4 && clean[3]) {
		third = [clean[2] ?? "", "ایران", clean[3]]
			.filter(Boolean)
			.join(" ");
	}
	return [first, second, third].map((part) => part.trim()) as [
		string,
		string,
		string,
	];
}

const slotsFromValue = (
	value: [string, string, string] | string,
): string[] => {
	if (Array.isArray(value)) return value.map((part) => String(part ?? ""));
	const trimmed = (value ?? "").trim();
	if (!trimmed) return ["", "", ""];
	const tokens = trimmed.split(/\s+/);
	return [tokens[0] ?? "", tokens[1] ?? "", tokens.slice(2).join(" ")];
};

export function platePartsFromTuple(
	kind: PlateKind,
	value?: [string, string, string] | string,
): string[] {
	if (kind === "unavailable") return [];
	const specs = PLATE_PART_SPECS[kind];
	if (value === undefined || value === null) {
		return specs.map(() => "");
	}
	const slots = slotsFromValue(value);

	if (kind === "national") {
		const prefix = normalizePlateDigits(slots[0] ?? "").slice(0, 2);
		const letter = normalizePlatePart(specs[1], slots[1] ?? "");
		let serial = "";
		let iran = "";
		if (slots.length >= 4) {
			serial = normalizePlateDigits(slots[2] ?? "").slice(0, 3);
			iran = normalizePlateDigits(slots[3] ?? "").slice(0, 2);
		} else {
			const tailDigits = normalizePlateDigits(slots[2] ?? "");
			serial = tailDigits.slice(0, 3);
			iran = tailDigits.slice(3, 5);
		}
		return [prefix, letter, serial, iran];
	}

	const rest = (slots[2] ?? "").trim()
		? (slots[2] ?? "").trim().split(/\s+/)
		: [];
	const assembled = [slots[0] ?? "", slots[1] ?? "", ...rest];
	return specs.map((spec, index) =>
		normalizePlatePart(spec, assembled[index] ?? "")
	);
}

export function validatePlateParts(
	kind: PlateKind,
	parts: string[],
): string | null {
	if (kind === "unavailable") return null;
	const specs = PLATE_PART_SPECS[kind];
	for (let index = 0; index < specs.length; index++) {
		const spec = specs[index];
		const raw = (parts[index] ?? "").trim();
		if (spec.select) {
			const canonical = normalizePlatePart(spec, raw);
			if (!canonical) return `${spec.label} نامعتبر است.`;
			continue;
		}
		if (raw.length === 0) return `${spec.label} را وارد کنید.`;
		let onlyDigits = true;
		for (const char of raw) {
			if (digitToAscii(char) === undefined) {
				onlyDigits = false;
				break;
			}
		}
		if (!onlyDigits) return `${spec.label} نامعتبر است.`;
		const digits = normalizePlateDigits(raw);
		const max = spec.digits ?? digits.length;
		const min = spec.key === "lower_second" ? 1 : max;
		if (digits.length < min || digits.length > max) {
			return `${spec.label} نامعتبر است.`;
		}
	}
	return null;
}

export function plateSummary(kind: PlateKind, parts: string[]): string {
	if (kind === "unavailable") return "";
	if (kind === "national") {
		const [prefix = "", letter = "", serial = "", iran = ""] = parts ?? [];
		const output = [
			toPersianDigits(prefix),
			normalizeLetterText(letter),
			toPersianDigits(serial),
		];
		if (iran) output.push("ایران", toPersianDigits(iran));
		return output.filter(Boolean).join(" ");
	}
	return (parts ?? [])
		.map((part) => toPersianDigits((part ?? "").trim()))
		.filter(Boolean)
		.join(" ");
}
