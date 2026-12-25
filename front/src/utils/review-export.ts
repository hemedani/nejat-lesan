import type { ReportDetailDoc, ReportSource } from "@/types/report-detail";

const escapeHtml = (value: unknown): string => {
	const text = value === undefined || value === null ? "" : String(value);
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
};

export function buildReviewExportJson(
	source: ReportSource,
	report: ReportDetailDoc,
	now: Date = new Date(),
): string {
	return JSON.stringify({
		exportedAt: now.toISOString(),
		source,
		report,
	}, null, 2);
}

export function reviewExportFilename(
	_source: ReportSource,
	report: ReportDetailDoc,
): string {
	const raw = report.report_id || report._id || "report";
	const safe = String(raw)
		.trim()
		.replace(/[^A-Za-z0-9._-]+/g, "-")
		.replace(/^-+|-+$/g, "") || "report";
	return `report-${safe}.json`;
}

export function buildReviewPrintHtml(
	source: ReportSource,
	report: ReportDetailDoc,
): string {
	const sourceLabel = source === "accident" ? "تصادف" : "گزارش حادثه";
	const location = report.location?.coordinates
		? `${report.location.coordinates[1]}، ${report.location.coordinates[0]}`
		: "";
	const officer = report.officer
		? [report.officer.first_name, report.officer.last_name]
			.filter(Boolean)
			.join(" ")
		: "";
	const attachments = (report.attachments ?? [])
		.map((attachment) => attachment.name || attachment._id || "")
		.filter(Boolean)
		.join("، ");
	const vehicles = (report.vehicle_dtos ?? []).length;
	const description = report.description ??
		report.incident_payload?.description ?? "";
	const rows: Array<[string, string]> = [
		["شناسه گزارش", report.report_id || report._id || ""],
		["سریال", report.serial !== undefined ? String(report.serial) : ""],
		["نوع منبع", sourceLabel],
		["وضعیت بررسی", report.review_status ?? ""],
		["تاریخ تصادف", report.date_of_accident ?? ""],
		["زمان وقوع", report.occurred_at ?? ""],
		["زمان ثبت", report.reported_at ?? ""],
		["مسیر عبور", report.travel_direction ?? ""],
		["کیلومتر", report.kilometer !== undefined ? String(report.kilometer) : ""],
		["متر", report.meter !== undefined ? String(report.meter) : ""],
		["موقعیت مکانی", location],
		["شرح", description],
		["تعداد فوتی", report.dead_count !== undefined ? String(report.dead_count) : ""],
		["تعداد مجروح", report.injured_count !== undefined ? String(report.injured_count) : ""],
		["مأمور", officer],
		["تعداد وسایل نقلیه", String(vehicles)],
		["مستندات", attachments],
	];
	const bodyRows = rows
		.map(([label, value]) =>
			`<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`
		)
		.join("\n");
	return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<title>چاپ نسخه ذخیره‌شده</title>
<style>
body { background: #fff; color: #111; font-family: Tahoma, sans-serif; margin: 24px; }
h1 { font-size: 20px; margin: 0 0 16px; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #ccc; padding: 8px; text-align: right; vertical-align: top; }
th { width: 180px; background: #f5f5f5; }
@media print { body { margin: 0; } }
</style>
</head>
<body>
<h1>چاپ نسخه ذخیره‌شده</h1>
<table>
${bodyRows}
</table>
</body>
</html>`;
}
