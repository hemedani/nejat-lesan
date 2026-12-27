import {
	assert,
	assertEquals,
} from "https://deno.land/std@0.208.0/testing/asserts.ts";
import {
	ADMIN_MESSAGES,
	applyNumberingChanges,
	archiveReasonError,
	DEFAULT_NUMBERING,
	isAdminLevel,
	isAdminRoleLevel,
	listItemError,
	normalizeAdminLabel,
	normalizeNumberingInput,
	numberingChanges,
	parseAuditChanges,
	renumberError,
	reportTypeKey,
	reviewHistoryActionLabel,
	suggestReportNumber,
	toAsciiDigits,
	toPersianDigits,
	userFormError,
} from "../src/shared/reviewAdminPolicy.ts";

Deno.test("digit conversion handles Persian and Arabic digits", () => {
	assertEquals(toAsciiDigits("۱۲۳۴۵۶۷۸۹۰"), "1234567890");
	assertEquals(toAsciiDigits("٠١٢٣٤٥٦٧٨٩"), "0123456789");
	assertEquals(toAsciiDigits("21-۱۴۰۵"), "21-1405");
	assertEquals(toPersianDigits("22-1405"), "۲۲-۱۴۰۵");
	assertEquals(toPersianDigits(19), "۱۹");
});

Deno.test("label normalisation unifies yeh/kaf, ZWNJ and spacing", () => {
	assertEquals(normalizeAdminLabel("  برخورد  رگباری "), "برخورد رگباری");
	assertEquals(normalizeAdminLabel("برخورد\u200cرگباری"), "برخورد رگباری");
	assertEquals(normalizeAdminLabel("برخورد ي ك"), "برخورد ی ک");
	assertEquals(normalizeAdminLabel("ABC"), "abc");
});

Deno.test("admin level helpers", () => {
	assert(isAdminLevel("Manager"));
	assert(isAdminLevel("Ghost"));
	for (
		const level of ["Patrol", "OrgHead", "UnitHead", "Editor", "Enterprise"]
	) {
		assert(!isAdminLevel(level), `${level} is not admin`);
	}
	assert(!isAdminLevel(undefined));
	assert(isAdminRoleLevel("Manager"));
	assert(isAdminRoleLevel("Ghost"));
	assert(!isAdminRoleLevel("Patrol"));
});

Deno.test("report type key picks the numbering prefix family", () => {
	assertEquals(reportTypeKey("incident_report", {}), "defect");
	assertEquals(
		reportTypeKey("accident", { incident_type: "road_breakdown" }),
		"defect",
	);
	assertEquals(
		reportTypeKey("accident", { incident_type: "road_obstacle" }),
		"defect",
	);
	assertEquals(
		reportTypeKey("accident", { incident_type: "other" }),
		"defect",
	);
	assertEquals(
		reportTypeKey("accident", {
			incident_type: "accident",
			facility_damage_dtos: [{ _id: "1" }],
		}),
		"damage",
	);
	assertEquals(
		reportTypeKey("accident", {
			incident_type: "accident",
			equipment_damages: [{ _id: "1" }],
		}),
		"damage",
	);
	assertEquals(
		reportTypeKey("accident", { incident_type: "accident" }),
		"crash",
	);
	assertEquals(reportTypeKey("accident", {}), "crash");
});

Deno.test("numbering input validation", () => {
	const ok = normalizeNumberingInput({
		damage: "۲۲",
		crash: "۲۱",
		defect: "۳۲",
		next: "۲۰",
	});
	assertEquals(ok.error, undefined);
	assertEquals(ok.numbering, {
		damage: "22",
		crash: "21",
		defect: "32",
		next: 20,
	});

	assertEquals(
		normalizeNumberingInput({
			damage: "2",
			crash: "21",
			defect: "32",
			next: 1,
		})
			.error,
		ADMIN_MESSAGES.numberingPrefix,
	);
	assertEquals(
		normalizeNumberingInput({
			damage: "22",
			crash: "22",
			defect: "32",
			next: 1,
		})
			.error,
		ADMIN_MESSAGES.numberingDistinct,
	);
	assertEquals(
		normalizeNumberingInput({
			damage: "22",
			crash: "21",
			defect: "32",
			next: 0,
		})
			.error,
		ADMIN_MESSAGES.numberingNext,
	);
	assertEquals(
		normalizeNumberingInput({
			damage: "22",
			crash: "21",
			defect: "32",
			next: 100000,
		}).error,
		ADMIN_MESSAGES.numberingNext,
	);
	assertEquals(
		normalizeNumberingInput({
			damage: "22",
			crash: "21",
			defect: "32",
			next: "abc",
		}).error,
		ADMIN_MESSAGES.numberingNext,
	);
});

Deno.test("numbering changes and fold round-trip", () => {
	const after = { damage: "23", crash: "21", defect: "32", next: 24 };
	const changes = numberingChanges(DEFAULT_NUMBERING, after);
	assertEquals(changes.length, 2);
	assertEquals(changes[0], {
		path: "پیشوند تصادف با آسیب",
		before: "۲۲",
		after: "۲۳",
	});
	assertEquals(changes[1], {
		path: "شماره ترتیبی بعدی",
		before: "۱۹",
		after: "۲۴",
	});
	assertEquals(numberingChanges(DEFAULT_NUMBERING, DEFAULT_NUMBERING), []);
	assertEquals(applyNumberingChanges(DEFAULT_NUMBERING, changes), after);
	// Unknown path and malformed values are ignored, leaving the base intact.
	assertEquals(
		applyNumberingChanges(DEFAULT_NUMBERING, [
			{ path: "نامعتبر", before: "", after: "x" },
			{ path: "پیشوند تصادف با آسیب", before: "22", after: "۲" },
		]),
		DEFAULT_NUMBERING,
	);
});

Deno.test("suggestion advances over taken numbers", () => {
	const year = 1405;
	const taken = new Set([
		`22-${year}2256019`,
		`22-${year}2256020`,
	]);
	const suggestion = suggestReportNumber({
		numbering: { ...DEFAULT_NUMBERING, next: 19 },
		typeKey: "damage",
		year,
		existing: taken,
	});
	assertEquals(suggestion.proposal, `22-${year}2256021`);
	assertEquals(suggestion.sequence, 22);

	const free = suggestReportNumber({
		numbering: DEFAULT_NUMBERING,
		typeKey: "crash",
		year,
		existing: [],
	});
	assertEquals(free.proposal, `21-${year}2256019`);
	assertEquals(free.sequence, 20);
});

Deno.test("renumber validation", () => {
	const taken = new Set(["21-14052256020"]);
	assertEquals(
		renumberError({
			current: "21-14052256019",
			next: "21-14052256020",
			reason: "اصلاح",
			taken,
		}),
		ADMIN_MESSAGES.renumberDuplicate,
	);
	assertEquals(
		renumberError({
			current: "21-14052256019",
			next: "21-14052256019",
			reason: "اصلاح",
			taken,
		}),
		ADMIN_MESSAGES.renumberDuplicate,
	);
	assertEquals(
		renumberError({
			current: "21-14052256019",
			next: "123",
			reason: "اصلاح",
			taken,
		}),
		ADMIN_MESSAGES.renumberInvalid,
	);
	assertEquals(
		renumberError({
			current: "21-14052256019",
			next: "21-14052256021",
			reason: "  ",
			taken,
		}),
		ADMIN_MESSAGES.renumberInvalid,
	);
	assertEquals(
		renumberError({
			current: "21-14052256019",
			next: "۲۱-۱۴۰۵۲۲۵۶۰۲۱",
			reason: "اصلاح",
			taken,
		}),
		null,
	);
});

Deno.test("archive reason is mandatory", () => {
	assertEquals(archiveReasonError(""), ADMIN_MESSAGES.reasonRequired);
	assertEquals(archiveReasonError("   "), ADMIN_MESSAGES.reasonRequired);
	assertEquals(archiveReasonError(undefined), ADMIN_MESSAGES.reasonRequired);
	assertEquals(archiveReasonError("تکراری است"), null);
});

Deno.test("user form keeps at least one active user per managed role", () => {
	const users = [
		{ _id: "a", level: "Manager", is_active: true },
		{ _id: "b", level: "Ghost", is_active: true },
		{ _id: "c", level: "Patrol", is_active: true },
	];
	assertEquals(
		userFormError({
			users,
			editingId: "a",
			next: { first_name: "علی", level: "Manager", is_active: true },
		}),
		null,
	);
	assertEquals(
		userFormError({
			users,
			editingId: "a",
			next: { first_name: "", level: "Manager", is_active: true },
		}),
		ADMIN_MESSAGES.userName,
	);
	assertEquals(
		userFormError({
			users,
			editingId: "a",
			next: { first_name: "علی", level: "Patrol", is_active: true },
		}),
		ADMIN_MESSAGES.userRole,
	);
	assertEquals(
		userFormError({
			users,
			editingId: "a",
			next: { first_name: "علی", level: "Manager", is_active: false },
		}),
		ADMIN_MESSAGES.userLastActive,
	);
	// Deactivating the last Manager after another Manager was promoted away.
	assertEquals(
		userFormError({
			users: [
				{ _id: "a", level: "Manager", is_active: true },
				{ _id: "b", level: "Ghost", is_active: true },
			],
			editingId: "a",
			next: { first_name: "علی", level: "Ghost", is_active: false },
		}),
		ADMIN_MESSAGES.userLastActive,
	);
	// A second Manager makes deactivating the first fine.
	assertEquals(
		userFormError({
			users: [
				{ _id: "a", level: "Manager", is_active: true },
				{ _id: "d", level: "Manager", is_active: true },
			],
			editingId: "a",
			next: { first_name: "علی", level: "Manager", is_active: false },
		}),
		null,
	);
	// Patrol users are outside the managed set.
	assertEquals(
		userFormError({
			users: [{ _id: "c", level: "Patrol", is_active: true }],
			editingId: "c",
			next: { first_name: "پ", level: "Ghost", is_active: true },
		}),
		null,
	);
});

Deno.test("list item label is non-empty and normalised-unique", () => {
	const items = [
		{ _id: "1", label: "رگباری" },
		{ _id: "2", label: "دوربرگردان" },
	];
	assertEquals(
		listItemError({ items, label: "  " }),
		ADMIN_MESSAGES.listLabel,
	);
	assertEquals(
		listItemError({ items, label: "رگباری" }),
		ADMIN_MESSAGES.listDuplicate,
	);
	assertEquals(
		listItemError({ items, label: " رگباري " }),
		ADMIN_MESSAGES.listDuplicate,
	);
	assertEquals(
		listItemError({ items, editingId: "1", label: "رگباری" }),
		null,
	);
	assertEquals(listItemError({ items, label: "جدید" }), null);
});

Deno.test("review history action labels", () => {
	assertEquals(reviewHistoryActionLabel("submitted"), "ارسال");
	assertEquals(reviewHistoryActionLabel("started_review"), "شروع بررسی");
	assertEquals(reviewHistoryActionLabel("returned"), "برگشت برای اصلاح");
	assertEquals(reviewHistoryActionLabel("resubmitted"), "ارسال مجدد");
	assertEquals(reviewHistoryActionLabel("approved"), "تأیید");
	assertEquals(reviewHistoryActionLabel("completed"), "تکمیل");
	assertEquals(reviewHistoryActionLabel("reopened"), "بازگشایی");
	assertEquals(reviewHistoryActionLabel("rejected"), "رد گزارش");
	assertEquals(reviewHistoryActionLabel("restored"), "بازگردانی گزارش");
	assertEquals(reviewHistoryActionLabel(""), "رویداد بررسی");
});

Deno.test("audit change parser accepts arrays and JSON strings", () => {
	const rows = parseAuditChanges([
		{ path: "hidden", before: "فعال", after: "بایگانی‌شده" },
	]);
	assertEquals(rows, [
		{ path: "hidden", before: "فعال", after: "بایگانی‌شده" },
	]);
	assertEquals(
		parseAuditChanges(
			JSON.stringify([{ path: "x", before: "a", after: "b" }]),
		),
		[{ path: "x", before: "a", after: "b" }],
	);
	assertEquals(parseAuditChanges("not-json"), []);
	assertEquals(parseAuditChanges(null), []);
});
