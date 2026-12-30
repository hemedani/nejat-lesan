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

import { useState } from "react";
import type { FormDefinition, Rule } from "@forms";
import { allFieldKeys, literalOptions, findNodeIn } from "./form-types";
import { LEAF_OPS, describeRule, unresolvedRulePaths } from "./rule-editor";
import SelectBox from "@/components/atoms/Select";

type AnyRule = Rule & Record<string, unknown>;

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
	const fields = allFieldKeys(definition).filter((field) => field.key !== excludeKey);
	const knownPaths = allFieldKeys(definition).map((field) => field.path);
	const unresolved = unresolvedRulePaths(rule, knownPaths);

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
					{rule ? describeRule(rule, labels) || "تنظیم شده" : "بدون شرط"}
				</span>
			</button>

			{open && (
				<div className="space-y-3 border-t border-line p-3">
					<p className="text-xs text-fg-muted">{hint}</p>

					{rule && (
						<div className="rounded-lg bg-emerald-400/10 p-3 text-sm">
							<strong>معنی شرط:</strong> {describeRule(rule, labels)}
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
	onChange,
}: {
	rule: AnyRule;
	definition: FormDefinition;
	labels: Map<string, string>;
	onChange: (rule: Rule) => void;
}) {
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
	const rootKey = String(rule.path ?? "").split(/[.[]/)[0];
	const sourceNode = findNodeIn(definition, rootKey);
	const valueOptions = sourceNode ? literalOptions(sourceNode) : [];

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
					onChange({
						op: value,
						path: rule.path,
						...(next?.needsValue ? { value: rule.value ?? "" } : {}),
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
					<SelectBox
						className="w-48"
						ariaLabel="مقدار شرط"
						placeholder="انتخاب کنید"
						options={valueOptions.map((option) => ({
							value: option.value,
							label: option.label,
						}))}
						value={Array.isArray(rule.value) ? (rule.value as string[])[0] ?? "" : String(rule.value ?? "")}
						onValueChange={(value) =>
							onChange({
								...rule,
								// `in`/`anyIn`/`nin`/`everyIn` take a list.
								value: ["in", "nin", "anyIn", "everyIn"].includes(rule.op)
									? [value]
									: value,
							} as Rule)
						}
						minHeight="38px"
					/>
				) : (
					<input
						className="rounded-lg border border-line p-2 text-sm"
						value={Array.isArray(rule.value) ? (rule.value as string[]).join("، ") : String(rule.value ?? "")}
						onChange={(event) =>
							onChange({
								...rule,
								value: ["in", "nin", "anyIn", "everyIn"].includes(rule.op)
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