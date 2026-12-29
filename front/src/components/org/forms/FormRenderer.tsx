"use client";

import { useMemo, useState } from "react";
import type {
	AnswerTree,
	AnswerValue,
	ContentNode,
	FieldNode,
	FormDefinition,
	OptionItem,
} from "@forms";
import {
	isNodeVisible,
	mergeReferenceOptions,
	resolveOptions,
	validateForm,
	visiblePages,
} from "@forms";
import { PatrolDateField } from "@/components/patrol/PatrolDateField";
import { PatrolDateTimeField } from "@/components/patrol/PatrolDateTimeField";
import { AnswerFileList } from "@/components/report/attachment-viewer";
import { attachmentIndex, resolveFileAnswer } from "@/services/answer-files";
import type { AttachmentDto } from "@/types/report-detail";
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

type RepeatableNode = Extract<ContentNode, { kind: "repeatable" }>;
type Row = Record<string, AnswerValue>;

export function referenceOptionsFor(
	node: ContentNode,
	referenceOptions?: ReferenceOptionMap,
	answers?: AnswerTree,
	scope: AnswerValue[] = [],
): OptionItem[] {
	if (node.kind !== "field") return [];
	if (node.options?.kind === "literal") return node.options.items ?? [];
	if (node.options?.kind === "reference") {
		const modelItems = (referenceOptions?.[node.options.model] ?? []).map(
			(option) => ({ value: option._id, label: option.name }),
		);
		const merged = mergeReferenceOptions(node.options, modelItems);
		return resolveOptions(
			{ ...node, options: { kind: "literal", items: merged } },
			answers ?? {},
			scope,
		);
	}
	if (node.type === "boolean") {
		return [{ value: "بله", label: "بله" }, { value: "خیر", label: "خیر" }];
	}
	// Catalog-backed sources (`catalog_components`) read a sibling field from
	// the current scope, so they need the live answers to resolve.
	return resolveOptions(node, answers ?? {}, scope);
}

export function FormRenderer({
	definition,
	answers,
	onChange,
	referenceOptions,
	attachments,
	disabled,
	showStatus = true,
	showErrors = true,
}: {
	definition: FormDefinition;
	answers: AnswerTree;
	onChange: (next: AnswerTree) => void;
	referenceOptions?: ReferenceOptionMap;
	attachments?: AttachmentDto[];
	disabled?: boolean;
	showStatus?: boolean;
	/** Hide per-field validation messages (read-only views, unsaved legacy data). */
	showErrors?: boolean;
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
		showErrors ? result.errors.filter((issue) => issue.nodeKey === nodeKey) : [];
	const warningsFor = (nodeKey: string) =>
		showErrors ? result.warnings.filter((issue) => issue.nodeKey === nodeKey) : [];

	return (
		<div className="space-y-4" dir="rtl">
			<div className="flex flex-wrap gap-1 rounded-lg bg-surface-sunken p-1">
				{pages.map((candidate, index) => (
					<button
						key={candidate.key}
						type="button"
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
									attachments={attachments}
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
	attachments,
	disabled,
	errors,
	warnings,
	scope = [],
}: {
	node: ContentNode;
	definition: FormDefinition;
	answers: AnswerTree;
	onChange: (next: AnswerTree) => void;
	referenceOptions?: ReferenceOptionMap;
	attachments?: AttachmentDto[];
	disabled?: boolean;
	errors: Array<{ message: string }>;
	warnings: Array<{ message: string }>;
	scope?: AnswerValue[];
}) {
	if (!isNodeVisible(node, answers, scope)) return null;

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
						attachments={attachments}
						disabled={disabled}
						errors={errors}
						warnings={warnings}
						scope={scope}
					/>
				))}
			</div>
		);
	}

	if (node.kind === "repeatable") {
		const rows = Array.isArray(answers[node.key])
			? (answers[node.key] as Row[])
			: [];
		return (
			<RepeatableBlock
				node={node}
				rows={rows}
				onRowsChange={(next) => onChange({ ...answers, [node.key]: next })}
				answers={answers}
				definition={definition}
				referenceOptions={referenceOptions}
				attachments={attachments}
				disabled={disabled}
				scope={scope}
			/>
		);
	}

	const options = referenceOptionsFor(node, referenceOptions, answers, scope);
	const value = answers[node.key];

	return (
		<div>
			<label className="mb-1 block text-sm font-medium">{node.label}</label>
			{node.description && (
				<p className="mb-1 text-xs text-fg-muted">{node.description}</p>
			)}

			<FieldInput
				node={node}
				value={value}
				options={options}
				disabled={disabled}
				attachments={attachments}
				onChangeValue={(next) => {
					const updated: AnswerTree = { ...answers };
					if (next === undefined) delete updated[node.key];
					else updated[node.key] = next;
					onChange(updated);
				}}
			/>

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

/**
 * One repeatable group, at any depth.
 *
 * Nested repeatables (`vehicles[].driver[]`) are rendered recursively with the
 * enclosing row as the evaluation scope, so a `visibleWhen` inside a driver row
 * resolves against that row's own answers.
 */
function RepeatableBlock({
	node,
	rows,
	onRowsChange,
	answers,
	definition,
	referenceOptions,
	attachments,
	disabled,
	scope,
}: {
	node: RepeatableNode;
	rows: Row[];
	onRowsChange: (rows: Row[]) => void;
	answers: AnswerTree;
	definition: FormDefinition;
	referenceOptions?: ReferenceOptionMap;
	attachments?: AttachmentDto[];
	disabled?: boolean;
	scope: AnswerValue[];
}) {
	const atMax = typeof node.maxItems === "number" && rows.length >= node.maxItems;

	return (
		<div className="rounded-lg border border-dashed border-line p-2">
			<div className="mb-2 flex items-center justify-between gap-2">
				<span className="text-sm font-medium">{node.label}</span>
				{!disabled && !atMax && (
					<button
						type="button"
						className="tint-emerald rounded-lg border border-tint-border px-2 py-1 text-xs text-tint-fg"
						onClick={() => onRowsChange([...rows, {}])}
					>
						+ افزودن
					</button>
				)}
			</div>
			{rows.length === 0 && (
				<p className="text-xs text-fg-faint">موردی ثبت نشده است.</p>
			)}
			{rows.map((row, index) => (
				<div key={index} className="mb-2 rounded-lg bg-surface-sunken p-2 last:mb-0">
					<div className="mb-1 flex items-center justify-between text-xs text-fg-muted">
						<span>
							{node.itemLabel ?? node.label}{" "}
							{(index + 1).toLocaleString("fa-IR")}
						</span>
						{!disabled && (
							<button
								type="button"
								className="text-rose-400"
								onClick={() =>
									onRowsChange(rows.filter((_, itemIndex) => itemIndex !== index))}
							>
								حذف
							</button>
						)}
					</div>
					<div className="space-y-2">
						{node.children.map((child) => (
							<RenderRowNode
								key={child.key}
								node={child}
								row={row}
								scope={[...scope, row]}
								answers={answers}
								definition={definition}
								referenceOptions={referenceOptions}
								attachments={attachments}
								disabled={disabled}
								onRowChange={(next) =>
									onRowsChange(
										rows.map((item, itemIndex) =>
											itemIndex === index ? next : item
										),
									)}
							/>
						))}
					</div>
				</div>
			))}
		</div>
	);
}

/** A node inside a repeatable row: field, group, or a nested repeatable. */
function RenderRowNode({
	node,
	row,
	scope,
	answers,
	definition,
	referenceOptions,
	attachments,
	disabled,
	onRowChange,
}: {
	node: ContentNode;
	row: Row;
	scope: AnswerValue[];
	answers: AnswerTree;
	definition: FormDefinition;
	referenceOptions?: ReferenceOptionMap;
	attachments?: AttachmentDto[];
	disabled?: boolean;
	onRowChange: (next: Row) => void;
}) {
	if (!isNodeVisible(node, answers, scope)) return null;

	if (node.kind === "group") {
		return (
			<div className="space-y-2 rounded-lg border border-line p-2">
				{node.label && (
					<span className="text-xs text-fg-muted">{node.label}</span>
				)}
				{node.children.map((child) => (
					<RenderRowNode
						key={child.key}
						node={child}
						row={row}
						scope={scope}
						answers={answers}
						definition={definition}
						referenceOptions={referenceOptions}
						attachments={attachments}
						disabled={disabled}
						onRowChange={onRowChange}
					/>
				))}
			</div>
		);
	}

	if (node.kind === "repeatable") {
		const rows = Array.isArray(row[node.key]) ? (row[node.key] as Row[]) : [];
		return (
			<RepeatableBlock
				node={node}
				rows={rows}
				onRowsChange={(next) => onRowChange({ ...row, [node.key]: next })}
				answers={answers}
				definition={definition}
				referenceOptions={referenceOptions}
				attachments={attachments}
				disabled={disabled}
				scope={scope}
			/>
		);
	}

	const field = node as FieldNode;
	const options = referenceOptionsFor(field, referenceOptions, answers, scope);
	const value = row[field.key];

	return (
		<div>
			<label className="mb-1 block text-xs font-medium">{field.label}</label>
			{field.description && (
				<p className="mb-1 text-[11px] text-fg-muted">{field.description}</p>
			)}
			<FieldInput
				node={field}
				value={value}
				options={options}
				disabled={disabled}
				attachments={attachments}
				onChangeValue={(next) => {
					const updated: Row = { ...row };
					if (next === undefined) delete updated[field.key];
					else updated[field.key] = next;
					onRowChange(updated);
				}}
			/>
		</div>
	);
}

/** The control for one field, shared by page-level fields and row fields. */
function FieldInput({
	node,
	value,
	options,
	disabled,
	attachments,
	onChangeValue,
}: {
	node: FieldNode;
	value: AnswerValue | undefined;
	options: OptionItem[];
	disabled?: boolean;
	attachments?: AttachmentDto[];
	onChangeValue: (next: AnswerValue | undefined) => void;
}) {
	const files = useMemo(() => attachmentIndex(attachments), [attachments]);

	if (node.type === "file") {
		const resolved = resolveFileAnswer(value, files);
		return resolved ? (
			<AnswerFileList files={resolved} />
		) : (
			<p className="text-xs text-fg-faint">
				فایلی برای این فیلد ثبت نشده است.
			</p>
		);
	}

	if (node.type === "location") {
		return (
			<p className="rounded-lg border border-line bg-surface-sunken p-2 text-sm text-fg" dir="ltr">
				{formatLocationValue(value) ?? "ثبت نشده"}
			</p>
		);
	}

	if (node.type === "textarea") {
		return (
			<textarea
				disabled={disabled}
				className="w-full rounded-lg border border-line p-2 text-sm"
				value={String(value ?? "")}
				onChange={(event) => onChangeValue(event.target.value)}
			/>
		);
	}

	if (node.type === "date") {
		return (
			<PatrolDateField
				name={node.key}
				label=""
				value={toJalaliDateText(value)}
				disabled={disabled}
				onChange={(next) => onChangeValue(fromJalaliDateText(next))}
			/>
		);
	}

	if (node.type === "datetime") {
		return (
			<PatrolDateTimeField
				name={node.key}
				label=""
				value={typeof value === "string" ? value : undefined}
				disabled={disabled}
				onChange={(next) => onChangeValue(next)}
			/>
		);
	}

	if (node.type === "time") {
		return (
			<input
				disabled={disabled}
				type="time"
				className="w-full rounded-lg border border-line p-2 text-sm"
				value={String(value ?? "")}
				onChange={(event) => onChangeValue(event.target.value)}
			/>
		);
	}

	if (node.type === "boolean" || options.length > 0) {
		return (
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
									onChangeValue(
										selected
											? current.filter((item) => item !== option.value)
											: [...current, option.value],
									);
									return;
								}
								onChangeValue(selected ? undefined : option.value);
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
		);
	}

	if (node.options) {
		return (
			<p className="text-sm text-fg-muted">
				گزینه‌ای برای این فیلد در دسترس نیست.
			</p>
		);
	}

	return (
		<input
			disabled={disabled}
			type={node.type === "number" ? "number" : "text"}
			className="w-full rounded-lg border border-line p-2 text-sm"
			value={String(value ?? "")}
			onChange={(event) => onChangeValue(event.target.value)}
		/>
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
