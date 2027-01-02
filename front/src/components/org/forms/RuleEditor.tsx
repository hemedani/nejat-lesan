"use client";

/**
 * Interactive rule-tree editor.
 *
 * Lets an org admin express "اگر … و … آنگاه" without writing code, and shows a
 * Persian readback of the resulting rule so a mis-authored condition is visible
 * before it is published. Also warns about paths that do not resolve, because a
 * dangling path silently evaluates to false — the worst outcome, since the
 * author believes a field is conditional and it silently is not.
 */

import { useEffect, useId, useMemo, useState } from "react";
import { mergeReferenceOptions, type FormDefinition, type OptionItem, type Rule } from "@forms";
import {
	getReferenceOptions,
	type ReferenceOption,
} from "@/app/actions/form_definition/getReferenceOptions";
import { unwrapApiResponse } from "@/utils/api-response";
import { allFieldKeys, findNodeIn } from "./form-types";
import { LEAF_OPS, describeRule, rulePaths, unresolvedRulePaths } from "./rule-editor";
import SelectBox from "@/components/atoms/Select";
import RefSelect, { type RefOption } from "@/components/atoms/RefSelect";

type AnyRule = Rule & Record<string, unknown>;

const LIST_OPS = ["in", "nin", "anyIn", "everyIn"];

const referenceOptionCache = new Map<string, Promise<ReferenceOption[]>>();

const loadReferenceOptions = (model: string): Promise<ReferenceOption[]> => {
	let pending = referenceOptionCache.get(model);
	if (!pending) {
		pending = getReferenceOptions({ set: { model, limit: "500" } })
			.then((response) => {
				const data = unwrapApiResponse<{ items?: ReferenceOption[] }>(response);
				return data.items ?? [];
			})
			.catch(() => {
				referenceOptionCache.delete(model);
				return [];
			});
		referenceOptionCache.set(model, pending);
	}
	return pending;
};

const optionItemsForNode = (
	node: ReturnType<typeof findNodeIn>,
	modelRows: Record<string, ReferenceOption[]>,
): OptionItem[] => {
	if (!node || node.kind !== "field") return [];
	if (node.options?.kind === "literal") return node.options.items ?? [];
	if (node.options?.kind === "reference") {
		const rows = modelRows[node.options.model] ?? [];
		return mergeReferenceOptions(
			node.options,
			rows.map((row) => ({ value: row._id, label: row.name })),
		);
	}
	if (node.type === "boolean") {
		return [
			{ value: "بله", label: "بله" },
			{ value: "خیر", label: "خیر" },
		];
	}
	return [];
};

export function RuleEditor({
	title,
	hint,
	rule,
	definition,
	labels,
	excludeKey,
	onChange,
}: {
	title: string;
	hint: string;
	rule?: Rule;
	definition: FormDefinition;
	labels: Map<string, string>;
	excludeKey?: string;
	onChange: (rule: Rule | undefined) => void;
}) {
	const [open, setOpen] = useState(false);
	const [modelRows, setModelRows] = useState<Record<string, ReferenceOption[]>>({});
	const fields = allFieldKeys(definition).filter((field) => field.key !== excludeKey);
	const knownPaths = allFieldKeys(definition).map((field) => field.path);
	const unresolved = unresolvedRulePaths(rule, knownPaths);

	const modelsKey = useMemo(() => {
		const models = new Set<string>();
		for (const path of rulePaths(rule)) {
			const node = findNodeIn(definition, path.split(/[.[]/)[0]);
			if (node?.kind === "field" && node.options?.kind === "reference") {
				models.add(node.options.model);
			}
		}
		return [...models].sort().join("|");
	}, [definition, rule]);

	useEffect(() => {
		if (!open || !modelsKey) return;
		let alive = true;
		const models = modelsKey.split("|");
		void (async () => {
			const entries = await Promise.all(
				models.map(async (model) => [model, await loadReferenceOptions(model)] as const),
			);
			if (!alive) return;
			setModelRows((previous) => {
				const next = { ...previous };
				for (const [model, rows] of entries) next[model] = rows;
				return next;
			});
		})();
		return () => {
			alive = false;
		};
	}, [open, modelsKey]);

	const optionsForPath = (path: string): OptionItem[] =>
		optionItemsForNode(findNodeIn(definition, path.split(/[.[]/)[0]), modelRows);

	const valueLabel = (path: string, value: unknown): string | undefined =>
		optionsForPath(path).find((item) => item.value === String(value))?.label;

	if (fields.length === 0) {
		return (
			<div className="rounded-lg border border-line p-3 text-sm text-fg-muted">
				پس از افزودن فیلد دیگر، می‌توانید شرط تعریف کنید.
			</div>
		);
	}

	return (
		<div className="rounded-lg border border-line">
			<button
				type="button"
				className="flex w-full items-center justify-between p-3 text-right"
				onClick={() => setOpen((value) => !value)}
			>
				<span className="text-sm font-medium">{title}</span>
				<span className="text-xs text-fg-muted">
					{rule ? describeRule(rule, labels, valueLabel) || "تنظیم شده" : "بدون شرط"}
				</span>
			</button>

			{open && (
				<div className="space-y-3 border-t border-line p-3">
					<p className="text-xs text-fg-muted">{hint}</p>

					{rule && (
						<div className="rounded-lg bg-emerald-400/10 p-3 text-sm">
							<strong>معنی شرط:</strong> {describeRule(rule, labels, valueLabel)}
						</div>
					)}

					{unresolved.length > 0 && (
						<div className="tint-amber rounded-lg bg-tint-soft p-3 text-sm text-tint-fg">
							<strong>هشدار:</strong> این شرط به فیلدی اشاره می‌کند که وجود ندارد (
							{unresolved.join("، ")}) و هرگز برقرار نخواهد شد.
						</div>
					)}

					<div className="flex flex-wrap gap-2">
						<RuleButton
							label="همیشه"
							onClick={() => onChange({ op: "always" })}
							active={rule?.op === "always"}
						/>
						<RuleButton
							label="شرط ساده"
							onClick={() =>
								onChange({
									op: "eq",
									path: fields[0].path,
									value: "",
								} as Rule)
							}
							active={Boolean(rule && rule.op !== "and" && rule.op !== "or")}
						/>
						<RuleButton
							label="همه شرط‌ها (و)"
							onClick={() =>
								onChange({
									op: "and",
									rules: [
										{ op: "eq", path: fields[0].path, value: "" },
										{ op: "eq", path: fields[1]?.path ?? fields[0].path, value: "" },
									],
								})
							}
							active={rule?.op === "and"}
						/>
						<RuleButton
							label="یکی از شرط‌ها (یا)"
							onClick={() =>
								onChange({
									op: "or",
									rules: [
										{ op: "eq", path: fields[0].path, value: "" },
										{ op: "eq", path: fields[1]?.path ?? fields[0].path, value: "" },
									],
								})
							}
							active={rule?.op === "or"}
						/>
						{rule && (
							<RuleButton
								label="حذف شرط"
								onClick={() => onChange(undefined)}
								active={false}
								danger
							/>
						)}
					</div>

					{rule && rule.op !== "always" && (
						<RuleTreeEditor
							rule={rule as AnyRule}
							definition={definition}
							labels={labels}
							optionsForPath={optionsForPath}
							onChange={onChange}
						/>
					)}
				</div>
			)}
		</div>
	);
}

function RuleButton({
	label,
	onClick,
	active,
	danger,
}: {
	label: string;
	onClick: () => void;
	active: boolean;
	danger?: boolean;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className={[
				"rounded-lg border px-3 py-1.5 text-xs",
				active
					? "tint-emerald border-tint-border bg-tint-soft text-tint-fg"
					: "border-line bg-surface text-fg-muted hover:bg-surface-sunken",
				danger ? "border-rose-400/50 text-rose-400" : "",
			].join(" ")}
		>
			{label}
		</button>
	);
}

// ---------------------------------------------------------------------------

function RuleTreeEditor({
	rule,
	definition,
	labels,
	optionsForPath,
	onChange,
}: {
	rule: AnyRule;
	definition: FormDefinition;
	labels: Map<string, string>;
	optionsForPath: (path: string) => OptionItem[];
	onChange: (rule: Rule) => void;
}) {
	const instanceId = useId().replace(/[^a-zA-Z0-9_-]/g, "");

	if (rule.op === "and" || rule.op === "or") {
		const children = (rule.rules as AnyRule[] | undefined) ?? [];
		return (
			<div className="space-y-2 rounded-lg border border-dashed border-line p-3">
				{children.map((child, index) => (
					<div key={index} className="space-y-2">
						<div className="flex items-center justify-between text-xs text-fg-muted">
							<span>{rule.op === "and" ? "و" : "یا"}</span>
							{children.length > 2 && (
								<button
									type="button"
									className="text-rose-400 hover:underline"
									onClick={() =>
										onChange({
											...rule,
											rules: children.filter((_, i) => i !== index),
										} as Rule)
									}
								>
									حذف
								</button>
							)}
						</div>
						<RuleTreeEditor
							rule={child}
							definition={definition}
							labels={labels}
							optionsForPath={optionsForPath}
							onChange={(next) => {
								const updated = [...children];
								updated[index] = next as AnyRule;
								onChange({ ...rule, rules: updated } as Rule);
							}}
						/>
					</div>
				))}
				<button
					type="button"
					className="text-xs text-success-fg hover:underline"
					onClick={() =>
						onChange({
							...rule,
							rules: [
								...children,
								{ op: "eq", path: definitionFields(definition)[0]?.path ?? "", value: "" },
							],
						} as Rule)
					}
				>
					+ افزودن شرط
				</button>
			</div>
		);
	}

	const allFields = definitionFields(definition);
	const currentOpEntry = LEAF_OPS.find((entry) => entry.op === rule.op);
	const valueOptions = optionsForPath(String(rule.path ?? ""));
	const isListOp = LIST_OPS.includes(rule.op);
	const rawValue = rule.value;
	const currentValue = Array.isArray(rawValue)
		? String((rawValue as unknown[])[0] ?? "")
		: String(rawValue ?? "");
	const currentValues = (
		Array.isArray(rawValue)
			? rawValue
			: rawValue === undefined || rawValue === ""
				? []
				: [rawValue]
	).map(String);

	const withCurrentValue = (options: OptionItem[]): OptionItem[] => {
		if (isListOp) {
			const missing = currentValues
				.filter((value) => !options.some((option) => option.value === value))
				.map((value) => ({ value, label: value }));
			return [...options, ...missing];
		}
		if (currentValue && !options.some((option) => option.value === currentValue)) {
			return [...options, { value: currentValue, label: currentValue }];
		}
		return options;
	};

	const displayOptions: RefOption[] = withCurrentValue(valueOptions).map((option) => ({
		value: option.value,
		label: option.label,
	}));

	return (
		<div className="flex flex-wrap items-center gap-2">
			<SelectBox
				className="w-48"
				ariaLabel="فیلد شرط"
				options={allFields.map((field) => ({
					value: field.path,
					label: field.label,
				}))}
				value={String(rule.path ?? "")}
				onValueChange={(value) => onChange({ ...rule, path: value } as Rule)}
				clearable={false}
				minHeight="38px"
			/>

			<SelectBox
				className="w-44"
				ariaLabel="عملگر شرط"
				options={LEAF_OPS.map((entry) => ({
					value: entry.op,
					label: entry.label,
				}))}
				value={rule.op}
				onValueChange={(value) => {
					const next = LEAF_OPS.find((entry) => entry.op === value);
					const nextIsList = LIST_OPS.includes(value);
					const normalized = nextIsList
						? Array.isArray(rawValue)
							? rawValue
							: rawValue === undefined || rawValue === ""
								? []
								: [rawValue]
						: Array.isArray(rawValue)
							? (rawValue[0] ?? "")
							: (rawValue ?? "");
					onChange({
						op: value,
						path: rule.path,
						...(next?.needsValue ? { value: normalized } : {}),
					} as Rule);
				}}
				clearable={false}
				minHeight="38px"
			/>

			{rule.op === "count" ? (
				<div className="flex items-center gap-1 text-xs text-fg-muted">
					<input
						type="number"
						className="w-20 rounded-lg border border-line p-1.5"
						placeholder="حداقل"
						value={rule.gte ?? ""}
						onChange={(event) =>
							onChange({
								...rule,
								gte: event.target.value === "" ? undefined : Number(event.target.value),
							} as Rule)
						}
					/>
					<span>تا</span>
					<input
						type="number"
						className="w-20 rounded-lg border border-line p-1.5"
						placeholder="حداکثر"
						value={rule.lte ?? ""}
						onChange={(event) =>
							onChange({
								...rule,
								lte: event.target.value === "" ? undefined : Number(event.target.value),
							} as Rule)
						}
					/>
				</div>
			) : currentOpEntry?.needsValue ? (
				valueOptions.length > 0 ? (
					isListOp ? (
						<div className="w-64">
							<RefSelect
								instanceId={`${instanceId}-values`}
								label="مقادیر شرط"
								multiple
								options={displayOptions}
								value={displayOptions.filter((option) =>
									currentValues.includes(option.value),
								)}
								onChange={(selected) =>
									onChange({
										...rule,
										value: selected.map((option) => option.value),
									} as Rule)
								}
								placeholder="یک یا چند مقدار انتخاب کنید"
								rtl
							/>
						</div>
					) : (
						<SelectBox
							className="w-48"
							ariaLabel="مقدار شرط"
							placeholder="انتخاب کنید"
							options={displayOptions}
							value={currentValue}
							onValueChange={(value) =>
								onChange({
									...rule,
									value,
								} as Rule)
							}
							minHeight="38px"
						/>
					)
				) : (
					<input
						className="rounded-lg border border-line p-2 text-sm"
						value={Array.isArray(rule.value) ? (rule.value as string[]).join("، ") : String(rule.value ?? "")}
						onChange={(event) =>
							onChange({
								...rule,
								value: isListOp
									? event.target.value
											.split("،")
											.map((part) => part.trim())
											.filter(Boolean)
									: event.target.value,
							} as Rule)
						}
						placeholder="مقدار (برای چند مقدار با ، جدا کنید)"
					/>
				)
			) : null}
		</div>
	);
}

const definitionFields = (definition: FormDefinition) =>
	allFieldKeys(definition);
