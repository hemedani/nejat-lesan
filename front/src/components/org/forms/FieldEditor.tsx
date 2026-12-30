"use client";

/**
 * Per-field property editor.
 *
 * Everything an org admin can set on a field lives here, including the three
 * condition slots (`visibleWhen`, `requiredWhen`, `optionsFilter`) and the
 * cascade list. Kept separate from the tree so editing a deep field's options
 * does not re-render the whole builder.
 */

import { useEffect, useState } from "react";
import type {
	ContentNode,
	FieldNode,
	FormDefinition,
	FormIconName,
	OptionItem,
} from "@forms";
import {
	FIELD_TYPE_LABELS,
	OPTION_BEARING_TYPES,
	REFERENCE_MODEL_LABELS,
	allFieldKeys,
	remapFieldOptionValueReferences,
	updateNode,
	type FormKind,
} from "./form-types";
import { getReferenceModels, type ReferenceModelInfo } from "@/app/actions/form_definition/getReferenceModels";
import {
	getReferenceOptions,
	type ReferenceOption,
} from "@/app/actions/form_definition/getReferenceOptions";
import { unwrapApiResponse } from "@/utils/api-response";
import { RuleEditor } from "./RuleEditor";
import { IconPicker } from "./IconPicker";
import { BindingEditor } from "./BindingEditor";
import MyInput from "@/components/atoms/MyInput";
import SelectBox from "@/components/atoms/Select";
import RefSelect, { type RefOption } from "@/components/atoms/RefSelect";

/**
 * The models a `reference` question may draw options from, asked of the backend.
 *
 * The builder used to keep its own hardcoded list, which had drifted sixteen
 * models behind the server's allow-list — so it could offer a model the backend
 * rejects, and hide one the backend allows. The backend is the only list.
 */
function useReferenceModels(): {
	models: ReferenceModelInfo[];
	loading: boolean;
} {
	const [models, setModels] = useState<ReferenceModelInfo[]>([]);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		let alive = true;
		void (async () => {
			try {
				const { models } = await getReferenceModels();
				if (alive) setModels(models);
			} catch {
				if (alive) setModels([]);
			} finally {
				if (alive) setLoading(false);
			}
		})();
		return () => {
			alive = false;
		};
	}, []);

	return { models, loading };
}

export function FieldEditor({
	node,
	definition,
	formKind = "accident",
	onPatch,
	onReplaceDefinition,
}: {
	node: FieldNode;
	definition: Parameters<typeof allFieldKeys>[0];
	/** Decides which relations a question may bind to. */
	formKind?: FormKind;
	onPatch: (patch: Partial<FieldNode>) => void;
	/** Lets option-source changes remap rule values in the same update. */
	onReplaceDefinition?: (
		updater: (definition: FormDefinition) => FormDefinition,
	) => void;
}) {
	const fields = allFieldKeys(definition);
	const labels = new Map(fields.map((field) => [field.key, field.label]));
	const referenceModels = useReferenceModels();
	const hasOptions = OPTION_BEARING_TYPES.includes(node.type);

	const applyChange = (
		patch: Partial<FieldNode>,
		valueMap?: Map<string, string>,
	) => {
		if (!onReplaceDefinition) {
			onPatch(patch);
			return;
		}
		onReplaceDefinition((current) => {
			const patched = updateNode(
				current,
				node.key,
				patch as Partial<ContentNode>,
			);
			return valueMap && valueMap.size > 0
				? remapFieldOptionValueReferences(patched, node.key, valueMap)
				: patched;
		});
	};

	const changeType = (value: string) => {
		const nextType = value as FieldNode["type"];
		const literalCount = node.options?.kind === "literal"
			? node.options.items?.length ?? 0
			: 0;
		if (nextType === "reference" && node.options?.kind !== "reference") {
			const model = pickReferenceModel(
				referenceModels.models,
				literalCount > 0,
			);
			const { options, valueMap } = buildReferenceOptions(
				node,
				model,
				referenceModels.models,
			);
			applyChange(
				{ type: nextType, options, optionsFilter: undefined },
				valueMap,
			);
			return;
		}
		onPatch({ type: nextType });
	};

	return (
		<div className="space-y-5" dir="rtl">
			<div className="grid gap-4 md:grid-cols-2">
				<label className="block">
					<span className="mb-1 block text-sm font-medium">عنوان فیلد</span>
					<MyInput
						value={node.label}
						onValueChange={(value) => onPatch({ label: value })}
						placeholder="مثلاً شدت تصادف"
					/>
				</label>
				<SelectBox
					label="نوع فیلد"
					options={Object.entries(FIELD_TYPE_LABELS).map(
						([value, label]) => ({ value, label }),
					)}
					value={node.type}
					onValueChange={changeType}
					clearable={false}
				/>
			</div>

			<label className="block">
				<span className="mb-1 block text-sm font-medium">راهنمای زیر فیلد (اختیاری)</span>
				<MyInput
					value={node.description ?? ""}
					onValueChange={(value) => onPatch({ description: value })}
					placeholder="توضیح کوتاهی که به مأمور نشان داده می‌شود"
				/>
			</label>

			<label className="block">
				<span className="mb-1 block text-sm font-medium">
					پیام خطای سفارشی (اختیاری)
				</span>
				<MyInput
					value={node.optionalHint ?? ""}
					onValueChange={(value) => onPatch({ optionalHint: value })}
					placeholder="در صورت خالی بودن، این پیام نمایش داده می‌شود"
				/>
			</label>

			{hasOptions && (
				<OptionsEditor
					node={node}
					referenceModels={referenceModels}
					applyChange={applyChange}
				/>
			)}

			{node.binding && node.binding.kind !== "dynamic" && (
				<div className="rounded-lg border border-line bg-surface-sunken px-3 py-2 text-xs text-fg-muted">
					<strong className="text-fg">پاسخ در فیلد</strong>{" "}
					<code className="rounded bg-surface-hover px-1">
						{node.binding.kind === "relation"
							? node.binding.path
							: node.binding.kind === "pure"
							? node.binding.path
							: node.binding.dto}
					</code>{" "}
					ذخیره می‌شود.
				</div>
			)}

			<BindingEditor
				node={node}
				formKind={formKind}
				definition={definition}
				onPatch={onPatch}
			/>

			<IconPicker
				value={node.icon}
				onChange={(icon) => onPatch({ icon: icon as FormIconName | undefined })}
				label="آیکون فیلد"
			/>


			<RuleEditor
				title="شرط نمایش"
				hint="اگر این شرط برقرار نباشد، فیلد نمایش داده نمی‌شود."
				rule={node.visibleWhen}
				definition={definition}
				labels={labels}
				// A field cannot be conditioned on itself: the condition would
				// depend on an answer the officer can never make.
				excludeKey={node.key}
				onChange={(rule) => onPatch({ visibleWhen: rule })}
			/>

			<RuleEditor
				title="شرط الزام"
				hint="فیلد فقط وقتی اجباری می‌شود که این شرط برقرار باشد."
				rule={node.requiredWhen}
				definition={definition}
				labels={labels}
				excludeKey={node.key}
				onChange={(rule) => onPatch({ requiredWhen: rule })}
			/>

			{hasOptions && node.options?.kind !== "reference" && (
				<RuleEditor
					title="شرط نمایش گزینه‌ها"
					hint="گزینه‌های فیلد را بر اساس پاسخ فیلد دیگری محدود می‌کند."
					rule={
						node.optionsFilter?.mode === "dynamic" ? node.optionsFilter.rule : undefined
					}
					definition={definition}
					labels={labels}
					excludeKey={node.key}
					onChange={(rule) =>
						applyChange({
							optionsFilter: rule
								? {
										mode: "dynamic",
										rule,
										values: currentValues(node),
									}
								: undefined,
						})
					}
				/>
			)}

			<CascadeEditor node={node} definition={definition} onPatch={onPatch} />

			{(node.validation?.minLength !== undefined ||
				node.validation?.maxLength !== undefined ||
				node.validation?.min !== undefined ||
				node.validation?.max !== undefined) && (
				<div className="rounded-lg border border-line bg-surface-sunken p-3 text-sm text-fg-muted">
					<strong>محدودیت عددی فعال است.</strong>{" "}
					{node.type === "number" ? (
						<span>
							بین {node.validation?.min ?? "—"} و {node.validation?.max ?? "—"}
						</span>
					) : (
						<span>
							طول بین {node.validation?.minLength ?? "—"} و{" "}
							{node.validation?.maxLength ?? "—"} نویسه
						</span>
					)}
				</div>
			)}
		</div>
	);
}

const currentValues = (node: FieldNode): string[] => {
	if (node.options?.kind === "literal") {
		return (node.options.items ?? []).map((item) => item.value);
	}
	if (node.options?.kind === "reference") {
		return (node.options.manualItems ?? []).map((item) => item.value);
	}
	return [];
};

// ---------------------------------------------------------------------------

type ReferenceOptionsSource = Extract<
	NonNullable<FieldNode["options"]>,
	{ kind: "reference" }
>;

const TONE_OPTIONS: Array<{ value: string; label: string }> = [
	{ value: "normal", label: "معمولی" },
	{ value: "warn", label: "هشدار" },
	{ value: "danger", label: "خطر" },
];

function pickReferenceModel(
	models: ReferenceModelInfo[],
	preserveManual: boolean,
): string {
	const labeled = models.filter((model) => REFERENCE_MODEL_LABELS[model.model]);
	const candidates = preserveManual
		? labeled.filter((model) => model.manualAllowed)
		: labeled;
	const withRecords = candidates.find((model) => model.hasRecords);
	return (withRecords ?? candidates[0] ?? labeled[0] ?? models[0])?.model ??
		"air_status";
}

function buildReferenceOptions(
	node: FieldNode,
	model: string,
	models: ReferenceModelInfo[],
): { options: ReferenceOptionsSource; valueMap: Map<string, string> } {
	const existing = node.options?.kind === "reference" ? node.options : undefined;
	if (existing) {
		return {
			options: {
				kind: "reference",
				model,
				...(existing.manualItems?.length
					? { manualItems: existing.manualItems }
					: {}),
			},
			valueMap: new Map(),
		};
	}

	const items = node.options?.kind === "literal" ? node.options.items ?? [] : [];
	const info = models.find((entry) => entry.model === model);
	const allowsManual = info ? info.manualAllowed : true;
	const valueMap = new Map<string, string>();
	const manualItems = allowsManual
		? items.map((item) => {
			const value = newManualOptionValue();
			valueMap.set(item.value, value);
			return { ...item, value };
		})
		: [];

	return {
		options: {
			kind: "reference",
			model,
			...(manualItems.length > 0 ? { manualItems } : {}),
		},
		valueMap,
	};
}

function OptionsEditor({
	node,
	referenceModels,
	applyChange,
}: {
	node: FieldNode;
	referenceModels: { models: ReferenceModelInfo[]; loading: boolean };
	applyChange: (
		patch: Partial<FieldNode>,
		valueMap?: Map<string, string>,
	) => void;
}) {
	const options = node.options;
	const isReferenceType = node.type === "reference";
	const unsupported = options &&
		options.kind !== "literal" &&
		options.kind !== "reference";

	if (unsupported) {
		return (
			<div className="space-y-2 rounded-xl border border-line bg-surface-sunken p-3">
				<p className="text-sm font-medium">گزینه‌ها</p>
				<p className="text-xs leading-5 text-fg-muted">
					منبع گزینه‌های این فیلد به‌صورت خودکار تعیین می‌شود و در فرم‌ساز
					قابل ویرایش نیست.
				</p>
			</div>
		);
	}

	const isReference = isReferenceType || options?.kind === "reference";
	const sourceKind: "literal" | "reference" = isReference
		? "reference"
		: "literal";
	const currentModel = options?.kind === "reference" ? options.model : "";
	const selectedModel = referenceModels.models.find(
		(model) => model.model === currentModel,
	);
	const manualItems = options?.kind === "reference"
		? options.manualItems ?? []
		: [];

	const switchToReference = () => {
		const literalCount = node.options?.kind === "literal"
			? node.options.items?.length ?? 0
			: 0;
		const model = pickReferenceModel(
			referenceModels.models,
			literalCount > 0,
		);
		const { options: next, valueMap } = buildReferenceOptions(
			node,
			model,
			referenceModels.models,
		);
		applyChange({ options: next, optionsFilter: undefined }, valueMap);
	};

	const switchToLiteral = () => {
		const items: OptionItem[] = [];
		const replacements = new Map<string, string>();
		const used = new Set<string>();
		for (const [index, item] of manualItems.entries()) {
			const base = item.label.trim() || `گزینه ${index + 1}`;
			let value = base;
			let suffix = 2;
			while (used.has(value)) value = `${base} ${suffix++}`;
			used.add(value);
			if (value !== item.value) replacements.set(item.value, value);
			items.push({ ...item, value });
		}
		applyChange(
			{ options: { kind: "literal", items } },
			replacements,
		);
	};

	const changeModel = (model: string) => {
		if (!model || model === currentModel) return;
		const { options: next, valueMap } = buildReferenceOptions(
			node,
			model,
			referenceModels.models,
		);
		applyChange({ options: next }, valueMap);
	};

	const modelOptions = referenceModels.models.map((model) => ({
		value: model.model,
		label: `${
			REFERENCE_MODEL_LABELS[model.model] ?? model.model
		}${
			model.hasRecords
				? ` — ${model.count.toLocaleString("fa-IR")} رکورد`
				: " — بدون رکورد"
		}`,
	}));
	if (
		currentModel &&
		!referenceModels.models.some((model) => model.model === currentModel)
	) {
		modelOptions.unshift({
			value: currentModel,
			label: REFERENCE_MODEL_LABELS[currentModel] ?? currentModel,
		});
	}

	return (
		<div className="space-y-3 rounded-xl border border-line bg-surface-sunken p-3">
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="space-y-0.5">
					<p className="text-sm font-medium">گزینه‌ها</p>
					<p className="text-[11px] text-fg-muted">
						{sourceKind === "reference"
							? "گزینه‌ها از یک مدل مرجع خوانده می‌شوند."
							: "گزینه‌ها را به‌صورت دستی تعریف کنید."}
					</p>
				</div>
				{!isReferenceType && (
					<SourceTabs value={sourceKind} onChange={(next) => {
						if (next === "reference") switchToReference();
						else switchToLiteral();
					}} />
				)}
			</div>

			{sourceKind === "literal" ? (
				<OptionListEditor node={node} applyChange={applyChange} />
			) : (
				<div className="space-y-3">
					<SelectBox
						label="مدل مرجع"
						options={modelOptions}
						value={currentModel}
						onValueChange={changeModel}
						placeholder="مدل مرجع را انتخاب کنید"
						loading={referenceModels.loading}
						clearable={false}
					/>

					{currentModel ? (
						<div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-fg-muted">
							<span className="font-medium text-fg">منبع گزینه‌ها:</span>
							<span>
								«{REFERENCE_MODEL_LABELS[currentModel] ?? currentModel}»
							</span>
							<code className="rounded bg-surface-hover px-1 text-[11px]">
								{currentModel}
							</code>
							{selectedModel && (
								<span>
									— {selectedModel.count.toLocaleString("fa-IR")} رکورد
								</span>
							)}
						</div>
					) : (
						<p className="rounded-lg border border-dashed border-line px-3 py-2 text-xs text-fg-muted">
							برای نمایش گزینه‌های یک مدل، ابتدا مدل مرجع را انتخاب کنید.
						</p>
					)}

					{selectedModel && !selectedModel.hasRecords &&
						manualItems.length === 0 && (
							<p className="rounded-lg border border-line bg-surface px-3 py-2 text-xs leading-5 text-warning-fg">
								این مدل هیچ رکوردی ندارد؛ گزینه‌ای برای نمایش وجود نخواهد
								داشت و فعال‌سازی فرم تا افزودن رکورد ممکن نیست.
							</p>
						)}

					{currentModel && (
						<ReferenceOptionsPicker
							key={`${node.key}-${currentModel}`}
							model={currentModel}
							count={selectedModel?.count}
							node={node}
							onPatch={applyChange}
						/>
					)}

					<p className="text-[11px] leading-5 text-fg-muted">
						رکوردهای مدل مرجع از سرور خوانده می‌شوند. برای کاتالوگ‌های
						پشتیبانی‌شده می‌توانید گزینه‌های دستی هم در کنار گزینه‌های مدل
						تعریف کنید.
					</p>

					{selectedModel && !selectedModel.manualAllowed && (
						<p className="text-[11px] text-fg-muted">
							این مدل امکان افزودن گزینه دستی ندارد.
						</p>
					)}
					{selectedModel && !selectedModel.manualAllowed &&
						manualItems.length > 0 && (
							<p className="rounded-lg border border-line bg-surface px-3 py-2 text-xs leading-5 text-warning-fg">
								این مدل گزینه دستی نمی‌پذیرد؛ گزینه‌های دستی موجود را حذف
								کنید یا مدل دیگری انتخاب کنید.
							</p>
						)}

					{currentModel &&
						(selectedModel?.manualAllowed || manualItems.length > 0) && (
							<ManualOptionsEditor
								node={node}
								onPatch={applyChange}
								canAdd={selectedModel?.manualAllowed ?? true}
							/>
						)}
				</div>
			)}
		</div>
	);
}

function SourceTabs({
	value,
	onChange,
}: {
	value: "literal" | "reference";
	onChange: (value: "literal" | "reference") => void;
}) {
	return (
		<div
			className="inline-flex rounded-xl border border-line bg-surface p-1"
			role="tablist"
			aria-label="منبع گزینه‌ها"
		>
			{([
				["literal", "فهرست دستی"],
				["reference", "از مدل مرجع"],
			] as const).map(([kind, label]) => (
				<button
					key={kind}
					type="button"
					role="tab"
					aria-selected={value === kind}
					onClick={() => {
						if (value !== kind) onChange(kind);
					}}
					className={[
						"rounded-lg px-3 py-1.5 text-xs transition-colors",
						value === kind
							? "bg-brand text-on-brand shadow-sm"
							: "text-fg-muted hover:bg-surface-hover hover:text-fg",
					].join(" ")}
				>
					{label}
				</button>
			))}
		</div>
	);
}

// ---------------------------------------------------------------------------

function ReferenceOptionsPicker({
	model,
	count,
	node,
	onPatch,
}: {
	model: string;
	count?: number;
	node: FieldNode;
	onPatch: (patch: Partial<FieldNode>) => void;
}) {
	const [query, setQuery] = useState("");
	const [items, setItems] = useState<ReferenceOption[]>([]);
	const [known, setKnown] = useState<Map<string, ReferenceOption>>(
		() => new Map(),
	);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	const source =
		node.options?.kind === "reference" ? node.options : undefined;
	const allowedIds = source?.allowedIds ?? [];
	const allowedKey = allowedIds.join("|");

	useEffect(() => {
		let alive = true;
		setLoading(true);
		setError(null);
		const normalizedQuery = query.trim();
		const timer = setTimeout(
			async () => {
				try {
					const response = await getReferenceOptions({
						set: {
							model,
							...(normalizedQuery ? { search: normalizedQuery } : {}),
							limit: "500",
						},
					});
					const data = unwrapApiResponse<{ items?: ReferenceOption[] }>(
						response,
					);
					if (alive) setItems(data.items ?? []);
				} catch {
					if (alive) {
						setItems([]);
						setError("دریافت رکوردهای مدل ناموفق بود.");
					}
				} finally {
					if (alive) setLoading(false);
				}
			},
			normalizedQuery ? 250 : 0,
		);

		return () => {
			alive = false;
			clearTimeout(timer);
		};
	}, [model, query]);

	useEffect(() => {
		const ids = allowedKey ? allowedKey.split("|") : [];
		const missing = ids.filter((id) => !known.has(id));
		if (missing.length === 0) return;
		let alive = true;
		void (async () => {
			try {
				const response = await getReferenceOptions({
					set: { model, ids: missing, limit: "500" },
				});
				const data = unwrapApiResponse<{ items?: ReferenceOption[] }>(
					response,
				);
				if (!alive) return;
				const fetched = data.items ?? [];
				if (fetched.length === 0) return;
				setKnown((previous) => {
					const next = new Map(previous);
					for (const item of fetched) next.set(item._id, item);
					return next;
				});
			} catch {
				// Fall back to the raw id as the chip label.
			}
		})();
		return () => {
			alive = false;
		};
	}, [model, allowedKey, known]);

	const writeAllowed = (next: string[]) => {
		if (!source) return;
		const unique = [...new Set(next)];
		const base = { ...source };
		if (unique.length === 0) {
			delete base.allowedIds;
		} else {
			base.allowedIds = unique;
		}
		onPatch({ options: base });
	};

	const selectedOptions: RefOption[] = allowedIds.map((id) => ({
		value: id,
		label: known.get(id)?.name ?? id,
	}));

	const optionMap = new Map<string, RefOption>();
	for (const item of items) {
		optionMap.set(item._id, { value: item._id, label: item.name });
	}
	for (const option of selectedOptions) {
		if (!optionMap.has(option.value)) optionMap.set(option.value, option);
	}
	const selectOptions = [...optionMap.values()];

	const handleSelect = (next: RefOption[]) => {
		setKnown((previous) => {
			const updated = new Map(previous);
			for (const option of next) {
				updated.set(option.value, {
					_id: option.value,
					name: option.label,
				});
			}
			return updated;
		});
		writeAllowed(next.map((option) => option.value));
	};

	const selectedCount = allowedIds.length.toLocaleString("fa-IR");
	const showTruncationNote =
		!loading &&
		!error &&
		items.length >= 500 &&
		(query.trim() ? true : (count ?? 0) > 500);

	return (
		<div className="space-y-2 rounded-lg border border-line bg-surface p-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<span className="text-xs font-medium text-fg">
						رکوردهای فعال مدل
					</span>
					<span className="rounded-full bg-surface-hover px-2 py-0.5 text-[11px] text-fg-muted">
						{allowedIds.length > 0
							? `${selectedCount} انتخاب‌شده`
							: "همه رکوردها"}
					</span>
				</div>
				{allowedIds.length > 0 && (
					<button
						type="button"
						className="text-xs text-fg-muted hover:text-fg hover:underline"
						onClick={() => writeAllowed([])}
					>
						پاک کردن انتخاب
					</button>
				)}
			</div>
			<p className="text-[11px] leading-5 text-fg-muted">
				{allowedIds.length > 0
					? "فقط رکوردهای انتخاب‌شده به مأمور نمایش داده می‌شوند. با خالی کردن انتخاب، همه رکوردهای مدل فعال می‌شوند."
					: "همه رکوردهای این مدل به مأمور نمایش داده می‌شوند. برای محدود کردن، رکوردهای موردنظر را انتخاب کنید."}
			</p>
			<RefSelect
				multiple
				rtl
				instanceId={`reference-options-${node.key}-${model}`}
				label=""
				options={selectOptions}
				value={selectedOptions}
				placeholder="انتخاب رکوردهای مجاز…"
				loading={loading}
				onSearch={setQuery}
				onChange={handleSelect}
			/>
			{error && <p className="text-xs text-danger-fg">{error}</p>}
			{showTruncationNote && (
				<p className="text-[11px] text-fg-muted">
					فقط ۵۰۰ رکورد اول نمایش داده می‌شود؛ برای یافتن رکوردهای بیشتر
					از جستجو استفاده کنید.
				</p>
			)}
		</div>
	);
}

// ---------------------------------------------------------------------------

function newManualOptionValue(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(12));
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function ManualOptionsEditor({
	node,
	onPatch,
	canAdd,
}: {
	node: FieldNode;
	onPatch: (patch: Partial<FieldNode>) => void;
	canAdd: boolean;
}) {
	const items: OptionItem[] =
		node.options?.kind === "reference" ? node.options.manualItems ?? [] : [];

	const write = (next: OptionItem[]) => {
		if (node.options?.kind !== "reference") return;
		const base = { ...node.options };
		if (next.length === 0) {
			delete base.manualItems;
			onPatch({ options: base });
			return;
		}
		onPatch({ options: { ...base, manualItems: next } });
	};

	return (
		<div className="space-y-2 rounded-lg border border-line bg-surface p-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<span className="text-xs font-medium text-fg">
						گزینه‌های دستی
					</span>
					{items.length > 0 && (
						<span className="rounded-full bg-surface-hover px-2 py-0.5 text-[11px] text-fg-muted">
							{items.length.toLocaleString("fa-IR")}
						</span>
					)}
				</div>
				{canAdd && (
					<button
						type="button"
						className="rounded-lg border border-dashed border-line px-2.5 py-1 text-xs text-success-fg hover:bg-success-soft"
						onClick={() =>
							write([
								...items,
								{
									value: newManualOptionValue(),
									label: `گزینه دستی ${items.length + 1}`,
									tone: "normal",
								},
							])
						}
					>
						+ افزودن گزینه دستی
					</button>
				)}
			</div>

			{items.length === 0 ? (
				<p className="text-xs text-fg-faint">
					هنوز گزینه دستی تعریف نشده است.
				</p>
			) : (
				<ul className="space-y-2">
					{items.map((item, index) => (
						<li
							key={item.value}
							className="flex flex-col gap-2 rounded-xl border border-line bg-surface-sunken p-2 sm:flex-row sm:items-center"
						>
							<MyInput
								value={item.label}
								onValueChange={(value) => {
									const next = [...items];
									next[index] = { ...item, label: value };
									write(next);
								}}
								placeholder="عنوان گزینه"
							/>
							<SelectBox
								className="w-28 shrink-0"
								minHeight="38px"
								options={TONE_OPTIONS}
								value={item.tone ?? "normal"}
								onValueChange={(value) => {
									const next = [...items];
									next[index] = {
										...item,
										tone: value as OptionItem["tone"],
									};
									write(next);
								}}
								clearable={false}
								ariaLabel="شدت نمایش گزینه"
							/>
							<button
								type="button"
								className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-danger-fg hover:bg-danger-soft"
								onClick={() => write(items.filter((_, i) => i !== index))}
							>
								حذف
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

// ---------------------------------------------------------------------------

function OptionListEditor({
	node,
	applyChange,
}: {
	node: FieldNode;
	applyChange: (
		patch: Partial<FieldNode>,
		valueMap?: Map<string, string>,
	) => void;
}) {
	const items: OptionItem[] =
		node.options?.kind === "literal" ? node.options.items ?? [] : [];

	const write = (next: OptionItem[], valueMap?: Map<string, string>) => {
		const patch: Partial<FieldNode> = {
			options: { kind: "literal", items: next },
		};
		const filter = node.optionsFilter;
		if (filter?.mode === "dynamic") {
			patch.optionsFilter = {
				...filter,
				values: next.map((item) => item.value),
			};
		}
		applyChange(patch, valueMap);
	};

	return (
		<div className="space-y-2">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<span className="text-xs text-fg-muted">
					{items.length.toLocaleString("fa-IR")} گزینه تعریف شده است
				</span>
				<button
					type="button"
					className="rounded-lg border border-dashed border-line px-2.5 py-1 text-xs text-success-fg hover:bg-success-soft"
					onClick={() =>
						write([
							...items,
							{
								value: `گزینه ${items.length + 1}`,
								label: `گزینه ${items.length + 1}`,
							},
						])
					}
				>
					+ افزودن گزینه
				</button>
			</div>

			{items.length === 0 ? (
				<p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-xs text-fg-muted">
					هنوز گزینه‌ای تعریف نشده است. بدون گزینه، این فیلد گزینه‌ای برای
					نمایش ندارد.
				</p>
			) : (
				<ul className="space-y-2">
					{items.map((item, index) => (
						<li
							key={index}
							className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-2 sm:flex-row sm:items-center"
						>
							<MyInput
								value={item.label}
								onValueChange={(value) => {
									const next = [...items];
									const previousValue = item.value;
									next[index] = { ...item, label: value, value };
									const valueMap = previousValue !== value
										? new Map([[previousValue, value]])
										: undefined;
									write(next, valueMap);
								}}
								placeholder="عنوان گزینه"
							/>
							<SelectBox
								className="w-28 shrink-0"
								minHeight="38px"
								options={TONE_OPTIONS}
								value={item.tone ?? "normal"}
								onValueChange={(value) => {
									const next = [...items];
									next[index] = {
										...item,
										tone: value as OptionItem["tone"],
									};
									write(next);
								}}
								clearable={false}
								ariaLabel="شدت نمایش گزینه"
							/>
							<button
								type="button"
								className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-danger-fg hover:bg-danger-soft"
								onClick={() => write(items.filter((_, i) => i !== index))}
							>
								حذف
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

// ---------------------------------------------------------------------------

/**
 * Cascade clear editor.
 *
 * Changing a plate type invalidates the plate parts; changing a "damage
 * confirmed" answer invalidates the damage list. Declaring that here means the
 * officer never files a stale value that no longer means anything.
 */
function CascadeEditor({
	node,
	definition,
	onPatch,
}: {
	node: FieldNode;
	definition: Parameters<typeof allFieldKeys>[0];
	/** Decides which relations a question may bind to. */
	formKind?: FormKind;
	onPatch: (patch: Partial<FieldNode>) => void;
}) {
	const fields = allFieldKeys(definition).filter((field) => field.key !== node.key);
	const targets = node.clearOnChange ?? [];

	return (
		<div className="rounded-lg border border-line p-3">
			<span className="mb-1 block text-sm font-medium">
				پاک‌سازی خودکار فیلدهای وابسته
			</span>
			<p className="mb-2 text-xs text-fg-muted">
				با تغییر این فیلد، موارد انتخاب‌شده پاک می‌شوند تا مقدار بی‌معنا باقی نماند.
			</p>
			{fields.length === 0 ? (
				<p className="text-sm text-fg-muted">فیلد دیگری برای انتخاب وجود ندارد.</p>
			) : (
				<ul className="max-h-40 space-y-1 overflow-y-auto">
					{fields.map((field) => {
						const checked = targets.includes(field.key);
						return (
							<li key={field.key} className="flex items-center gap-2 text-sm">
								<input
									type="checkbox"
									checked={checked}
									id={`cascade-${node.key}-${field.key}`}
									onChange={(event) => {
										const next = event.target.checked
											? [...targets, field.key]
											: targets.filter((key) => key !== field.key);
										onPatch({ clearOnChange: next });
									}}
								/>
								<label htmlFor={`cascade-${node.key}-${field.key}`}>
									{field.label}
									<span className="text-xs text-fg-faint"> ({field.type})</span>
								</label>
							</li>
						);
					})}
				</ul>
			)}
		</div>
	);
}