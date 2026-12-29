"use client";

import { useMemo, useState } from "react";
import type {
	AnswerTree,
	AnswerValue,
	ContentNode,
	FormDefinition,
	OptionItem,
} from "@forms";
import { isNodeVisible, validateForm, visiblePages } from "@forms";
import { findNodeIn } from "./form-types";
import { PatrolDateField } from "@/components/patrol/PatrolDateField";
import { PatrolDateTimeField } from "@/components/patrol/PatrolDateTimeField";
import { formatJalaliInput, parseJalaliInput } from "@/utils/review-queue";

const pad2 = (value: number): string => String(value).padStart(2, "0");
const pad4 = (value: number): string => String(value).padStart(4, "0");

/** A stored Gregorian date (`YYYY-MM-DD…`) → Jalali input text (`YYYY/MM/DD`). */
function toJalaliDateText(value: unknown): string {
	if (typeof value !== "string" || !value.trim()) return "";
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
	if (!match) return value;
	try {
		return formatJalaliInput({
			year: Number(match[1]),
			month: Number(match[2]),
			day: Number(match[3]),
		});
	} catch {
		return value;
	}
}

/** Jalali input text (`YYYY/MM/DD`) → the stored Gregorian date (`YYYY-MM-DD`). */
function fromJalaliDateText(text?: string): string | undefined {
	if (!text) return undefined;
	const civil = parseJalaliInput(text);
	if (!civil) return text;
	return `${pad4(civil.year)}-${pad2(civil.month)}-${pad2(civil.day)}`;
}

export type ReferenceOptionMap = Record<
	string,
	Array<{ _id: string; name: string }>
>;

export function referenceOptionsFor(
	node: ContentNode,
	referenceOptions?: ReferenceOptionMap,
): OptionItem[] {
	if (node.kind !== "field") return [];
	if (node.options?.kind === "literal") return node.options.items ?? [];
	if (node.options?.kind !== "reference") {
		return node.type === "boolean"
			? [{ value: "بله", label: "بله" }, { value: "خیر", label: "خیر" }]
			: [];
	}
	const all = referenceOptions?.[node.options.model] ?? [];
	const allowed = node.options.allowedIds;
	const narrowed = allowed && allowed.length > 0
		? all.filter((option) => allowed.includes(option._id))
		: all;
	return narrowed.map((option) => ({
		value: option._id,
		label: option.name,
	}));
}

export function FormRenderer({
	definition,
	answers,
	onChange,
	referenceOptions,
	disabled,
	showStatus = true,
}: {
	definition: FormDefinition;
	answers: AnswerTree;
	onChange: (next: AnswerTree) => void;
	referenceOptions?: ReferenceOptionMap;
	disabled?: boolean;
	showStatus?: boolean;
}) {
	const [pageIndex, setPageIndex] = useState(0);
	const pages = useMemo(
		() => visiblePages(definition, answers),
		[definition, answers],
	);
	const page = pages[Math.min(pageIndex, Math.max(pages.length - 1, 0))];
	const result = useMemo(
		() => validateForm(definition, answers),
		[definition, answers],
	);

	if (definition.pages.length === 0) {
		return (
			<div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-fg-muted">
				محتویاتی برای نمایش وجود ندارد.
			</div>
		);
	}

	if (!page) {
		return (
			<div className="tint-amber rounded-xl border border-tint-border bg-tint-soft p-6 text-sm text-tint-fg">
				با پاسخ	های فعلی هیچ صفحه‌ای نمایش داده نمی‌شود. شرط‌های نمایش را بررسی کنید.
			</div>
		);
	}

	const errorsFor = (nodeKey: string) =>
		result.errors.filter((issue) => issue.nodeKey === nodeKey);
	const warningsFor = (nodeKey: string) =>
		result.warnings.filter((issue) => issue.nodeKey === nodeKey);

	return (
		<div className="space-y-4" dir="rtl">
			<div className="flex flex-wrap gap-1 rounded-lg bg-surface-sunken p-1">
				{pages.map((candidate, index) => (
					<button
						key={candidate.key}
						type="button"
						disabled={disabled}
						onClick={() => setPageIndex(index)}
						className={[
							"flex-1 rounded-md px-3 py-1.5 text-xs",
							index === pageIndex
								? "tint-blue bg-tint-soft text-tint-fg font-medium shadow-[0_0_20px_rgba(37,99,235,.12)]"
								: "text-fg-muted hover:bg-surface-hover hover:text-fg",
						].join(" ")}
					>
						{candidate.title}
						{result.blockedPages.includes(candidate.key) && (
							<span className="mr-1 text-rose-400">•</span>
						)}
					</button>
				))}
			</div>

			<div className="space-y-4">
				{page.sections?.map((section) => (
					<div key={section.key} className="rounded-xl border border-line p-3">
						<h4 className="mb-2 text-sm font-semibold">{section.title}</h4>
						<div className="space-y-3">
							{section.nodes?.map((node) => (
								<RenderNode
									key={node.key}
									node={node}
									definition={definition}
									answers={answers}
									onChange={onChange}
									referenceOptions={referenceOptions}
									disabled={disabled}
									errors={errorsFor(node.key)}
									warnings={warningsFor(node.key)}
								/>
							))}
						</div>
					</div>
				))}
			</div>

			{result.warnings.length > 0 && (
				<div className="rounded-xl border border-amber-400/20 bg-amber-400/10 p-3">
					<strong className="text-sm text-warning-fg">
						هشدار ({result.warnings.length})
					</strong>
					<ul className="mt-1 list-disc pr-5 text-sm text-warning-fg">
						{result.warnings.map((issue, index) => (
							<li key={index}>{issue.message}</li>
						))}
					</ul>
					<p className="mt-1 text-xs text-warning-fg">
						هشدارها مانع ارسال گزارش نیستند و فقط برای بازبینی هستند.
					</p>
				</div>
			)}

			{showStatus && (
				<div className="rounded-xl border border-line p-3 text-sm">
					<strong>وضعیت: </strong>
					{result.errors.length === 0 ? (
						<span className="text-success-fg">آماده ارسال</span>
					) : (
						<span className="text-danger-fg">
							{result.errors.length} خطا باقی مانده است
						</span>
					)}
				</div>
			)}
		</div>
	);
}

function RenderNode({
	node,
	definition,
	answers,
	onChange,
	referenceOptions,
	disabled,
	errors,
	warnings,
}: {
	node: ContentNode;
	definition: FormDefinition;
	answers: AnswerTree;
	onChange: (next: AnswerTree) => void;
	referenceOptions?: ReferenceOptionMap;
	disabled?: boolean;
	errors: Array<{ message: string }>;
	warnings: Array<{ message: string }>;
}) {
	if (!isNodeVisible(node, answers)) return null;

	if (node.kind === "group") {
		return (
			<div className="space-y-3 rounded-lg border border-line p-2">
				{node.label && (
					<span className="text-xs text-fg-muted">{node.label}</span>
				)}
				{node.children.map((child) => (
					<RenderNode
						key={child.key}
						node={child}
						definition={definition}
						answers={answers}
						onChange={onChange}
						referenceOptions={referenceOptions}
						disabled={disabled}
						errors={errors}
						warnings={warnings}
					/>
				))}
			</div>
		);
	}

	if (node.kind === "repeatable") {
		const rows = Array.isArray(answers[node.key])
			? (answers[node.key] as Array<Record<string, AnswerValue>>)
			: [];
		return (
			<div className="rounded-lg border border-dashed border-line p-2">
				<div className="mb-2 flex items-center justify-between">
					<span className="text-sm font-medium">{node.label}</span>
					{!disabled && (
						<button
							type="button"
							className="tint-emerald rounded-lg border border-tint-border px-2 py-1 text-xs text-tint-fg"
							onClick={() =>
								onChange({ ...answers, [node.key]: [...rows, {}] })}
						>
							+ افزودن
						</button>
					)}
				</div>
				{rows.map((row, index) => (
					<div key={index} className="mb-2 rounded-lg bg-surface-sunken p-2">
						<div className="mb-1 flex items-center justify-between text-xs text-fg-muted">
							<span>{node.itemLabel ?? `${node.label} ${index + 1}`}</span>
							{!disabled && (
								<button
									type="button"
									className="text-rose-400"
									onClick={() =>
										onChange({
											...answers,
											[node.key]: rows.filter((_, i) => i !== index),
										})}
								>
									حذف
								</button>
							)}
						</div>
						<div className="space-y-2">
							{node.children.map((child) => (
								<RenderRowField
									key={child.key}
									node={child}
									definition={definition}
									answers={answers}
									row={row}
									referenceOptions={referenceOptions}
									disabled={disabled}
									onRowChange={(next) => {
										const copy = [...rows];
										copy[index] = next;
										onChange({ ...answers, [node.key]: copy });
									}}
								/>
							))}
						</div>
					</div>
				))}
				{errors.map((issue, i) => (
					<p key={i} className="text-xs text-rose-400">
						{issue.message}
					</p>
				))}
			</div>
		);
	}

	const options = referenceOptionsFor(node, referenceOptions);
	const value = answers[node.key];
	const isReference = node.type === "reference";
	const referenceMissing = isReference && options.length === 0;

	return (
		<div>
			<label className="mb-1 block text-sm font-medium">{node.label}</label>
			{node.description && (
				<p className="mb-1 text-xs text-fg-muted">{node.description}</p>
			)}

			{node.type === "file" ? (
				<p className="text-sm text-fg-muted">
					فایل‌های این فیلد در بخش مستندات نگهداری می‌شوند و در اینجا قابل
					تغییر نیستند.
				</p>
			) : node.type === "location" ? (
				<p className="rounded-lg border border-line bg-surface-sunken p-2 text-sm text-fg" dir="ltr">
					{formatLocationValue(value) ?? "ثبت نشده"}
				</p>
			) : node.type === "textarea" ? (
				<textarea
					disabled={disabled}
					className="w-full rounded-lg border border-line p-2 text-sm"
					value={String(value ?? "")}
					onChange={(event) =>
						onChange({ ...answers, [node.key]: event.target.value })}
				/>
			) : node.type === "date" ? (
				<PatrolDateField
					name={node.key}
					label=""
					value={toJalaliDateText(value)}
					disabled={disabled}
					onChange={(next) => {
						const updated: AnswerTree = { ...answers };
						const text = fromJalaliDateText(next);
						if (text === undefined) delete updated[node.key];
						else updated[node.key] = text;
						onChange(updated);
					}}
				/>
			) : node.type === "datetime" ? (
				<PatrolDateTimeField
					name={node.key}
					label=""
					value={typeof value === "string" ? value : undefined}
					disabled={disabled}
					onChange={(next) => {
						const updated: AnswerTree = { ...answers };
						if (next === undefined) delete updated[node.key];
						else updated[node.key] = next;
						onChange(updated);
					}}
				/>
			) : node.type === "time" ? (
				<input
					disabled={disabled}
					type="time"
					className="w-full rounded-lg border border-line p-2 text-sm"
					value={String(value ?? "")}
					onChange={(event) =>
						onChange({ ...answers, [node.key]: event.target.value })}
				/>
			) : node.type === "boolean" || options.length > 0 ? (
				referenceMissing ? (
					<p className="text-sm text-fg-muted">
						گزینه‌ای برای این فهرست مرجع در دسترس نیست.
					</p>
				) : (
					<div className="flex flex-wrap gap-1">
						{options.map((option) => {
							const selected = node.type === "multi_select"
								? Array.isArray(value) && value.includes(option.value)
								: value === option.value;
							return (
								<button
									key={option.value}
									type="button"
									disabled={disabled}
									onClick={() => {
										if (disabled) return;
										if (node.type === "multi_select") {
											const current = Array.isArray(value)
												? (value as string[])
												: [];
											onChange({
												...answers,
												[node.key]: selected
													? current.filter((item) => item !== option.value)
													: [...current, option.value],
											});
											return;
										}
										const next = { ...answers };
										if (selected) delete next[node.key];
										else next[node.key] = option.value;
										onChange(next);
									}}
									className={[
										"rounded-lg border px-3 py-1.5 text-xs",
										selected
											? "tint-emerald border-tint-border bg-tint-soft text-tint-fg"
											: "border-line hover:bg-surface-sunken",
										option.tone === "danger" && !selected
											? "tint-rose border-tint-border text-tint-fg"
											: "",
										disabled ? "cursor-not-allowed opacity-70" : "",
									].join(" ")}
								>
									{option.label}
								</button>
							);
						})}
					</div>
				)
			) : (
				<input
					disabled={disabled}
					type={node.type === "number" ? "number" : "text"}
					className="w-full rounded-lg border border-line p-2 text-sm"
					value={String(value ?? "")}
					onChange={(event) =>
						onChange({ ...answers, [node.key]: event.target.value })}
				/>
			)}

			{errors.map((issue, index) => (
				<p key={index} className="mt-1 text-xs text-rose-400">
					{issue.message}
				</p>
			))}
			{warnings.map((issue, index) => (
				<p key={index} className="mt-1 text-xs text-warning-fg">
					⚠ {issue.message}
				</p>
			))}
		</div>
	);
}

/** `{latitude, longitude}` / `{lat, lng}` / GeoJSON Point → display text. */
function formatLocationValue(value: AnswerValue | undefined): string | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null;
	const row = value as Record<string, unknown>;
	let lat = row.latitude ?? row.lat;
	let lng = row.longitude ?? row.lng;
	if (
		(typeof lat !== "number" || typeof lng !== "number") &&
		row.type === "Point" && Array.isArray(row.coordinates)
	) {
		lng = row.coordinates[0];
		lat = row.coordinates[1];
	}
	if (
		typeof lat !== "number" || typeof lng !== "number" ||
		!Number.isFinite(lat) || !Number.isFinite(lng)
	) return null;
	return `${lat.toLocaleString("fa-IR", { maximumFractionDigits: 5 })}، ${
		lng.toLocaleString("fa-IR", { maximumFractionDigits: 5 })
	}`;
}

function RenderRowField({
	node,
	definition,
	answers,
	row,
	referenceOptions,
	disabled,
	onRowChange,
}: {
	node: ContentNode;
	definition: FormDefinition;
	answers: AnswerTree;
	row: Record<string, AnswerValue>;
	referenceOptions?: ReferenceOptionMap;
	disabled?: boolean;
	onRowChange: (next: Record<string, AnswerValue>) => void;
}) {
	const resolved = findNodeIn(definition, node.key);
	if (!resolved || resolved.kind !== "field") return null;
	if (!isNodeVisible(resolved, answers, [row])) return null;

	const options = referenceOptionsFor(resolved, referenceOptions);
	const value = row[resolved.key];

	return (
		<div>
			<label className="mb-1 block text-xs font-medium">
				{resolved.label}
			</label>
			{options.length > 0 ? (
				<div className="flex flex-wrap gap-1">
					{options.map((option) => (
						<button
							key={option.value}
							type="button"
							disabled={disabled}
							onClick={() => {
								if (disabled) return;
								if (resolved.type === "multi_select") {
									const current = Array.isArray(value)
										? (value as string[])
										: [];
									const selected = current.includes(option.value);
									onRowChange({
										...row,
										[resolved.key]: selected
											? current.filter((item) => item !== option.value)
											: [...current, option.value],
									});
									return;
								}
								onRowChange({ ...row, [resolved.key]: option.value });
							}}
							className={[
								"rounded border px-2 py-1 text-[11px]",
								Array.isArray(value)
									? value.includes(option.value)
										? "border-emerald-400/40 bg-emerald-400/10"
										: "border-line"
									: value === option.value
									? "border-emerald-400/40 bg-emerald-400/10"
									: "border-line",
							].join(" ")}
						>
							{option.label}
						</button>
					))}
				</div>
			) : (
				<input
					disabled={disabled}
					className="w-full rounded border border-line p-1.5 text-xs"
					value={String(value ?? "")}
					onChange={(event) =>
						onRowChange({ ...row, [resolved.key]: event.target.value })}
				/>
			)}
		</div>
	);
}
