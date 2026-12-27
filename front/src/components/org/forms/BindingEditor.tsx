"use client";

import { useEffect, useState } from "react";

import type { Binding, FieldNode, FormDefinition } from "@forms";

import {
	getBindableRelations,
	type BindablePureField,
	type BindableRelation,
} from "@/app/actions/form_definition/getBindableRelations";
import { FORM_KIND_LABELS, type FormKind } from "./form-types";

/**
 * What a bound answer writes into.
 *
 * This is the piece that makes a form's answers *count*. Without a binding, an
 * answer only lands in `dynamic_answers` — a flat snapshot that no aggregation can
 * join. With one, it becomes a real relation on the target model, so the same
 * charts that read accidents read form-filed reports.
 *
 * The choices are not a hand-written list: they come from
 * `form_definition.getBindableRelations`, which reads the target model's own
 * relations. The two lists that used to exist — the builder's and the mobile
 * mapper's — had drifted from the model, and a binding to a relation the model
 * lacked was silently discarded at submit time.
 */
export function BindingEditor({
	node,
	formKind,
	definition,
	onPatch,
}: {
	node: FieldNode;
	formKind: FormKind;
	definition: FormDefinition;
	onPatch: (patch: Partial<FieldNode>) => void;
}) {
	const [relations, setRelations] = useState<BindableRelation[]>([]);
	const [pureFields, setPureFields] = useState<BindablePureField[]>([]);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		let alive = true;
		setLoading(true);
		void (async () => {
			try {
				const { relations, pure } = await getBindableRelations({
					set: { formKind },
				});
				if (alive) {
					setRelations(relations);
					setPureFields(pure);
				}
			} catch {
				if (alive) {
					setRelations([]);
					setPureFields([]);
				}
			} finally {
				if (alive) setLoading(false);
			}
		})();
		return () => {
			alive = false;
		};
	}, [formKind]);

	const binding = node.binding;
	// A binding inside a repeatable row writes into that row's DTO rather than a
	// relation, so it has its own editor.
	const inRepeatable = definition.pages.some((page) =>
		(page.sections ?? []).some((section) =>
			(section.nodes ?? []).some((candidate) =>
				candidate.kind === "repeatable" &&
				(candidate.children ?? []).some((child) => child.key === node.key),
			),
		),
	);

	// `dynamic` binds to nothing, so it has no path to preselect.
	const selectedPath = !binding || binding.kind === "dynamic"
		? ""
		: binding.kind === "dto"
		? binding.dto
		: binding.path;
	const selectedKind = !binding || binding.kind === "dynamic"
		? ""
		: binding.kind;
	const selectedValue = selectedPath && selectedKind
		? `${selectedKind}:${selectedPath}`
		: "";
	const knownOptions = inRepeatable
		? relations.map((relation) => `dto:${relation.path}`)
		: [
			...relations.map((relation) => `relation:${relation.path}`),
			...pureFields.map((field) => `pure:${field.path}`),
		];
	const selectedIsStale = Boolean(selectedValue) &&
		!knownOptions.includes(selectedValue);

	return (
		<div className="rounded-lg border border-line bg-surface-sunken p-3">
			<p className="text-sm font-medium">ذخیره پاسخ در</p>
			<p className="mt-1 mb-2 text-xs text-fg-muted">
				محل ذخیرهٔ پاسخ این پرسش در مدل «
				{FORM_KIND_LABELS[formKind]}» تعیین می‌کند. بدون اتصال، پاسخ فقط
				به‌صورت متن آزاد ذخیره می‌شود و در تحلیل‌ها قابل استفاده نیست.
			</p>

			<select
				className="w-full rounded-lg border border-line bg-surface-sunken p-2 text-sm"
				value={selectedValue}
				disabled={loading}
				onChange={(event) => {
					const raw = event.target.value;
					if (!raw) {
						onPatch({ binding: undefined });
						return;
					}
					const colon = raw.indexOf(":");
					const kind = raw.slice(0, colon);
					const path = raw.slice(colon + 1);
					if (kind === "dto") {
						onPatch({
							binding: {
								kind: "dto",
								dto: path,
								field: node.key,
								from: node.key,
							} satisfies Binding,
						});
						return;
					}
					if (kind === "pure") {
						onPatch({
							binding: { kind: "pure", path } satisfies Binding,
						});
						return;
					}
					const relation = relations.find((row) => row.path === path);
					onPatch({
						binding: {
							kind: "relation",
							path,
							multi: relation?.multi,
						} satisfies Binding,
					});
				}}
			>
				<option value="">
					{loading ? "در حال دریافت…" : "ذخیره آزاد (بدون اتصال)"}
				</option>
				{selectedIsStale && (
					<option value={selectedValue}>
						{selectedPath} — این اتصال در مدل فعلی معتبر نیست
					</option>
				)}
				{inRepeatable ? (
					<optgroup label="ستون‌های ردیف تکراری (DTO)">
						{relations.map((relation) => (
							<option key={`dto:${relation.path}`} value={`dto:${relation.path}`}>
								{relation.label} — {relation.path} (ردیف «{node.label}»)
							</option>
						))}
					</optgroup>
				) : (
					<>
						<optgroup label="روابط مدل">
							{relations.map((relation) => (
								<option
									key={`relation:${relation.path}`}
									value={`relation:${relation.path}`}
								>
									{relation.label} — {relation.path}
									{relation.multi ? " (چند انتخابی)" : ""}
									{relation.required ? " — الزامی" : ""}
								</option>
							))}
						</optgroup>
						{pureFields.length > 0 && (
							<optgroup label="فیلدهای ساده">
								{pureFields.map((field) => (
									<option
										key={`pure:${field.path}`}
										value={`pure:${field.path}`}
									>
										{field.label} — {field.path}
									</option>
								))}
							</optgroup>
						)}
					</>
				)}
			</select>

			{selectedIsStale && (
				<p className="mt-2 text-xs text-warning-fg">
					این اتصال در مدل فعلی معتبر نیست.
				</p>
			)}

			{binding?.kind === "relation" && (
				<p className="mt-2 text-[11px] text-fg-muted">
					کلید ارسالی:{" "}
					<code className="rounded bg-surface-hover px-1">
						{relationSetKeyFor(binding.path, binding.multi)}
					</code>
				</p>
			)}
			{binding?.kind === "pure" && (
				<p className="mt-2 text-[11px] text-fg-muted">
					کلید ارسالی:{" "}
					<code className="rounded bg-surface-hover px-1">
						{binding.path}
					</code>
				</p>
			)}
		</div>
	);
}

/**
 * The wire key a binding produces.
 *
 * Mirrors `relationSetKey` in `@forms` so the builder shows the officer exactly
 * what is sent, and so a mismatch is visible here rather than at submit time.
 */
const relationSetKeyFor = (path: string, multi?: boolean): string => {
	const camel = path
		.split("_")
		.map((part, index) =>
			index === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1)
		)
		.join("");
	return multi ? `${camel}Ids` : `${camel}Id`;
};
