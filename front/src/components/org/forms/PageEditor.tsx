"use client";

import type { FormDefinition, FormIconName, PageNode } from "@forms";
import { allFieldKeys } from "./form-types";
import { RuleEditor } from "./RuleEditor";
import { IconPicker } from "./IconPicker";
import MyInput from "@/components/atoms/MyInput";
import SelectBox from "@/components/atoms/Select";

const PAGE_UI_OPTIONS = [
	{ value: "form", label: "فرم" },
	{ value: "review", label: "بازبینی" },
];

export function PageEditor({
	page,
	definition,
	onPatch,
}: {
	page: PageNode;
	definition: FormDefinition;
	onPatch: (patch: Partial<PageNode>) => void;
}) {
	const labels = new Map(
		allFieldKeys(definition).map((field) => [field.key, field.label]),
	);

	return (
		<div className="space-y-5" dir="rtl">
			<label className="block">
				<span className="mb-1 block text-sm font-medium">عنوان صفحه</span>
				<MyInput
					value={page.title}
					onValueChange={(value) => onPatch({ title: value })}
					placeholder="مثلاً مشخصات تصادف"
				/>
			</label>

			<label className="block">
				<span className="mb-1 block text-sm font-medium">توضیح صفحه</span>
				<MyInput
					type="textarea"
					rows={2}
					value={page.description ?? ""}
					onValueChange={(value) =>
						onPatch({ description: value.trim() ? value : undefined })
					}
					placeholder="اختیاری"
				/>
			</label>

			<IconPicker
				label="آیکون صفحه"
				value={page.icon}
				onChange={(icon) => onPatch({ icon: icon as FormIconName | undefined })}
			/>

			<SelectBox
				label="نوع صفحه"
				options={PAGE_UI_OPTIONS}
				value={page.ui ?? "form"}
				onValueChange={(value) =>
					onPatch({ ui: value === "review" ? "review" : "form" })
				}
				clearable={false}
			/>

			<RuleEditor
				title="شرط نمایش"
				hint="اگر این شرط برقرار نباشد، این صفحه نمایش داده نمی‌شود."
				rule={page.visibleWhen}
				definition={definition}
				labels={labels}
				onChange={(rule) => onPatch({ visibleWhen: rule })}
			/>

			<RuleEditor
				title="شرط الزام"
				hint="صفحه فقط وقتی اجباری می‌شود که این شرط برقرار باشد."
				rule={page.requiredWhen}
				definition={definition}
				labels={labels}
				onChange={(rule) => onPatch({ requiredWhen: rule })}
			/>
		</div>
	);
}
