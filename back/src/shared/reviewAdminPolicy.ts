/**
 * Pure policy for the patrol review center's superadmin surface (FR-019/FR-020).
 *
 * Everything here is free of models and I/O so the rules — numbering template,
 * exceptional renumbering, archive reason, user last-active rule, base-list
 * label uniqueness — can be asserted without a database. Acts in
 * `incident_report/oversight/admin` and the frontend `utils/review-admin.ts`
 * mirror the same messages.
 */

export type AdminNumbering = {
	damage: string;
	crash: string;
	defect: string;
	next: number;
};

export type ReportTypeKey = "damage" | "crash" | "defect";

export type AdminAuditChange = {
	path: string;
	before: string;
	after: string;
	targetId?: string;
};

export const DEFAULT_NUMBERING: AdminNumbering = {
	damage: "22",
	crash: "21",
	defect: "32",
	next: 19,
};

export const ADMIN_ACTIONS = {
	archive: "حذف منطقی گزارش",
	restore: "بازیابی گزارش",
	renumber: "اصلاح شماره گزارش",
	annotation: "یادداشت ممیزی",
	user: "مدیریت کاربران",
	list: "مدیریت فهرست پایه",
	numbering: "تنظیم شماره‌گذاری",
} as const;

export const ADMIN_ENTITY_TYPES = {
	settings: "settings",
	user: "user",
	accident: "accident",
	incidentReport: "incident_report",
} as const;

export const NUMBERING_LABELS: Record<keyof AdminNumbering, string> = {
	damage: "پیشوند تصادف با آسیب",
	crash: "پیشوند تصادف بدون آسیب",
	defect: "پیشوند خرابی تجهیزات",
	next: "شماره ترتیبی بعدی",
};

export const ADMIN_ROLE_LEVELS = ["Manager", "Ghost"] as const;
export type AdminRoleLevel = (typeof ADMIN_ROLE_LEVELS)[number];

export const ADMIN_ROLE_LABELS: Record<string, string> = {
	Manager: "مدیر سامانه",
	Ghost: "دسترسی کامل",
};

export const LIST_TITLES: Record<string, string> = {
	collision: "برخورد",
	equipment: "تجهیزات",
	vehicle: "وسیله نقلیه",
};

export const REPORT_NUMBER_PATTERN = /^\d{2}-\d{7,15}$/;

export const ADMIN_MESSAGES = {
	reasonRequired: "ثبت دلیل الزامی است.",
	renumberInvalid: "شماره معتبر و دلیل تغییر را وارد کنید.",
	renumberDuplicate: "شماره جدید باید متمایز و یکتا باشد.",
	numberingPrefix: "هر پیشوند باید دو رقمی باشد.",
	numberingDistinct: "پیشوند انواع گزارش باید متمایز باشد.",
	numberingNext: "شماره ترتیبی باید بین ۱ و ۹۹۹۹۹ باشد.",
	userName: "نام کاربر الزامی است.",
	userRole: "نقش کاربر معتبر نیست.",
	userLastActive: "برای هر نقش دست‌کم یک کاربر فعال لازم است.",
	listLabel: "مقدار فهرست الزامی است.",
	listDuplicate: "این مقدار قبلاً در فهرست ثبت شده است.",
	listCanonical: "فهرست نهایی انواع برخورد قابل تغییر نیست.",
	noteRequired: "متن یادداشت الزامی است.",
	archiveAlready: "این گزارش پیش‌تر بایگانی‌شده است.",
	archiveMissing: "این گزارش بایگانی‌شده نیست.",
	archiveLocked: "این گزارش بایگانی‌شده است و قابل ویرایش نیست.",
	archiveRenumber: "گزارش بایگانی‌شده قابل شماره‌گذاری نیست.",
	reportNotFound: "گزارش یافت نشد یا دسترسی ندارید.",
	userNotFound: "کاربر یافت نشد",
	userOutOfScope: "این کاربر در محدوده مدیریت مرکز بررسی نیست.",
	listNotFound: "مقدار فهرست یافت نشد",
	listInvalid: "فهرست پایه نامعتبر است.",
	eventNotFound: "رویداد ممیزی یافت نشد",
} as const;

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Convert Persian/Arabic digits to ASCII, leaving every other character alone. */
export const toAsciiDigits = (value: string): string => {
	let out = "";
	for (const char of String(value ?? "")) {
		const persian = PERSIAN_DIGITS.indexOf(char);
		if (persian >= 0) {
			out += String(persian);
			continue;
		}
		const arabic = ARABIC_DIGITS.indexOf(char);
		out += arabic >= 0 ? String(arabic) : char;
	}
	return out;
};

/** Fold Persian/Arabic digits to Persian for audit display. */
export const toPersianDigits = (value: string | number): string =>
	String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]);

/**
 * Comparison key for base-list labels: trim, unify Arabic yeh/kaf, turn ZWNJ
 * into a space, collapse whitespace and lowercase Latin letters.
 */
export const normalizeAdminLabel = (value: string): string =>
	String(value ?? "")
		.replace(/[يی]/g, "ی")
		.replace(/[كک]/g, "ک")
		.replace(/\u200c/g, " ")
		.trim()
		.replace(/\s+/g, " ")
		.toLowerCase();

export const isAdminLevel = (level?: string | null): boolean =>
	level === "Manager" || level === "Ghost";

export const isAdminRoleLevel = (level?: unknown): level is AdminRoleLevel =>
	level === "Manager" || level === "Ghost";

export const adminRoleLabel = (level?: string | null): string =>
	level ? ADMIN_ROLE_LABELS[level] ?? level : "—";

/**
 * Which numbering prefix a report uses. Non-accident reports and legacy
 * non-accident accident rows are `defect`; accidents with damage items are
 * `damage`; the rest are `crash`.
 */
export const reportTypeKey = (
	source: string,
	doc: Record<string, unknown>,
): ReportTypeKey => {
	if (source === "incident_report") return "defect";
	const incidentType = doc.incident_type;
	if (
		incidentType === "road_breakdown" || incidentType === "road_obstacle" ||
		incidentType === "other"
	) {
		return "defect";
	}
	const damages = doc.facility_damage_dtos;
	const equipment = doc.equipment_damages;
	if (Array.isArray(damages) && damages.length > 0) return "damage";
	if (Array.isArray(equipment) && equipment.length > 0) return "damage";
	return "crash";
};

export const normalizeNumberingInput = (
	input: Record<string, unknown>,
): { numbering?: AdminNumbering; error?: string } => {
	const damage = toAsciiDigits(String(input.damage ?? "").trim());
	const crash = toAsciiDigits(String(input.crash ?? "").trim());
	const defect = toAsciiDigits(String(input.defect ?? "").trim());
	const prefixes = [damage, crash, defect];
	if (!prefixes.every((prefix) => /^\d{2}$/.test(prefix))) {
		return { error: ADMIN_MESSAGES.numberingPrefix };
	}
	if (new Set(prefixes).size !== prefixes.length) {
		return { error: ADMIN_MESSAGES.numberingDistinct };
	}
	const nextRaw = toAsciiDigits(String(input.next ?? "").trim());
	if (!/^\d{1,5}$/.test(nextRaw)) {
		return { error: ADMIN_MESSAGES.numberingNext };
	}
	const next = Number(nextRaw);
	if (!Number.isInteger(next) || next < 1 || next > 99999) {
		return { error: ADMIN_MESSAGES.numberingNext };
	}
	return { numbering: { damage, crash, defect, next } };
};

export const numberingChanges = (
	before: AdminNumbering,
	after: AdminNumbering,
): AdminAuditChange[] => {
	const changes: AdminAuditChange[] = [];
	const keys: Array<keyof AdminNumbering> = [
		"damage",
		"crash",
		"defect",
		"next",
	];
	for (const key of keys) {
		if (before[key] === after[key]) continue;
		changes.push({
			path: NUMBERING_LABELS[key],
			before: toPersianDigits(before[key]),
			after: toPersianDigits(after[key]),
		});
	}
	return changes;
};

/** Rebuild the current numbering by folding audit changes over a base. */
export const applyNumberingChanges = (
	base: AdminNumbering,
	changes: AdminAuditChange[],
): AdminNumbering => {
	const next: AdminNumbering = { ...base };
	for (const change of changes ?? []) {
		const key =
			(Object.keys(NUMBERING_LABELS) as Array<keyof AdminNumbering>)
				.find((candidate) =>
					NUMBERING_LABELS[candidate] === change.path
				);
		if (!key) continue;
		const value = toAsciiDigits(String(change.after ?? "").trim());
		if (key === "next") {
			const parsed = Number(value);
			if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 99999) {
				next.next = parsed;
			}
		} else if (/^\d{2}$/.test(value)) {
			next[key] = value;
		}
	}
	return next;
};

/**
 * Suggest the next exceptional number for a report. Mirrors the prototype:
 * `<prefix>-<year>2256<sequence padded to 3>`, advancing until the candidate is
 * not in `existing`. The returned `sequence` is the next unused counter value.
 */
export const suggestReportNumber = ({
	numbering,
	typeKey,
	year,
	existing,
}: {
	numbering: AdminNumbering;
	typeKey: ReportTypeKey;
	year: string | number;
	existing: Iterable<string>;
}): { proposal: string; sequence: number } => {
	const taken = existing instanceof Set
		? existing
		: new Set<string>(existing as Iterable<string>);
	const prefix = numbering[typeKey];
	let sequence = numbering.next;
	let proposal = "";
	do {
		proposal = `${prefix}-${String(year)}2256${
			String(sequence).padStart(3, "0")
		}`;
		sequence += 1;
	} while (taken.has(proposal));
	return { proposal, sequence };
};

export const renumberError = ({
	current,
	next,
	reason,
	taken,
}: {
	current: string;
	next: string;
	reason?: string;
	taken: Iterable<string>;
}): string | null => {
	const number = toAsciiDigits(String(next ?? "").trim());
	const note = String(reason ?? "").trim();
	if (!REPORT_NUMBER_PATTERN.test(number) || !note) {
		return ADMIN_MESSAGES.renumberInvalid;
	}
	const used = taken instanceof Set
		? taken
		: new Set<string>(taken as Iterable<string>);
	if (number === current || used.has(number)) {
		return ADMIN_MESSAGES.renumberDuplicate;
	}
	return null;
};

export const archiveReasonError = (reason?: string): string | null =>
	String(reason ?? "").trim() ? null : ADMIN_MESSAGES.reasonRequired;

export type AdminUserLike = {
	_id: string;
	level?: string;
	is_active?: boolean;
};

export const userFormError = ({
	users,
	editingId,
	next,
}: {
	users: AdminUserLike[];
	editingId?: string;
	next: {
		first_name: string;
		last_name?: string;
		level: string;
		is_active: boolean;
	};
}): string | null => {
	if (!String(next.first_name ?? "").trim()) {
		return ADMIN_MESSAGES.userName;
	}
	if (!isAdminRoleLevel(next.level)) return ADMIN_MESSAGES.userRole;
	const managed = new Set<string>(ADMIN_ROLE_LEVELS);
	const presentRoles = new Set<string>();
	for (const user of users) {
		if (user.level && managed.has(user.level)) presentRoles.add(user.level);
	}
	presentRoles.add(next.level);
	const nextUsers = users.map((user) =>
		String(user._id) === String(editingId ?? "")
			? { ...user, level: next.level, is_active: next.is_active }
			: user
	);
	if (
		editingId &&
		!users.some((user) => String(user._id) === String(editingId))
	) {
		nextUsers.push({
			_id: editingId,
			level: next.level,
			is_active: next.is_active,
		});
	}
	for (const role of presentRoles) {
		const hasActive = nextUsers.some((user) =>
			user.level === role && user.is_active !== false
		);
		if (!hasActive) return ADMIN_MESSAGES.userLastActive;
	}
	return null;
};

export const listItemError = ({
	items,
	editingId,
	label,
}: {
	items: Array<{ _id: string; label: string }>;
	editingId?: string;
	label: string;
}): string | null => {
	const text = String(label ?? "").trim();
	if (!text) return ADMIN_MESSAGES.listLabel;
	const key = normalizeAdminLabel(text);
	const duplicate = items.some((item) =>
		String(item._id) !== String(editingId ?? "") &&
		normalizeAdminLabel(item.label) === key
	);
	if (duplicate) return ADMIN_MESSAGES.listDuplicate;
	return null;
};

const REVIEW_ACTION_LABELS: Record<string, string> = {
	submitted: "ارسال",
	started_review: "شروع بررسی",
	returned: "برگشت برای اصلاح",
	resubmitted: "ارسال مجدد",
	approved: "تأیید",
	completed: "تکمیل",
	reopened: "بازگشایی",
	rejected: "رد گزارش",
	restored: "بازگردانی گزارش",
};

export const reviewHistoryActionLabel = (action?: string): string =>
	(action && REVIEW_ACTION_LABELS[action]) || action || "رویداد بررسی";

/** Resolve an audit `changes` JSON cell to a change array. */
export const parseAuditChanges = (raw: unknown): AdminAuditChange[] => {
	let value: unknown = raw;
	if (typeof raw === "string") {
		try {
			value = JSON.parse(raw);
		} catch {
			return [];
		}
	}
	if (Array.isArray(value)) {
		return value
			.filter((item) => item && typeof item === "object")
			.map((item) => {
				const row = item as Record<string, unknown>;
				return {
					path: String(row.path ?? ""),
					before: String(row.before ?? ""),
					after: String(row.after ?? ""),
					...(typeof row.targetId === "string"
						? { targetId: row.targetId }
						: {}),
				};
			});
	}
	return [];
};
