"use client";

/**
 * Live preview.
 *
 * Renders the definition with the *real* shared engine through the same
 * interactive renderer the review editor uses, so what an org admin sees while
 * authoring is exactly what an officer gets. A separate preview implementation
 * would inevitably drift from the engine and quietly mislead.
 */

import { useEffect, useMemo, useState } from "react";
import type { AnswerTree, FormDefinition } from "@forms";
import {
	getReferenceOptions,
	type ReferenceOption,
} from "@/app/actions/form_definition/getReferenceOptions";
import { unwrapApiResponse } from "@/utils/api-response";
import { FormRenderer } from "./FormRenderer";
import { referenceModelsIn } from "./form-types";

type ReferenceOptionMap = Record<string, Array<{ _id: string; name: string }>>;

export function LivePreview({
	definition,
	referenceOptions,
}: {
	definition: FormDefinition;
	referenceOptions?: ReferenceOptionMap;
}) {
	const [answers, setAnswers] = useState<AnswerTree>({});
	const [fetchedOptions, setFetchedOptions] = useState<ReferenceOptionMap>({});
	const modelsKey = useMemo(
		() => referenceModelsIn(definition).join("\u0000"),
		[definition],
	);

	useEffect(() => {
		const models = modelsKey ? modelsKey.split("\u0000") : [];
		if (models.length === 0) {
			setFetchedOptions({});
			return;
		}
		let alive = true;
		void (async () => {
			const entries = await Promise.all(
				models.map(async (model) => {
					try {
						const response = await getReferenceOptions({
							set: { model, limit: "500" },
						});
						const data = unwrapApiResponse<{ items?: ReferenceOption[] }>(
							response,
						);
						return [
							model,
							(data.items ?? []).map((item) => ({
								_id: item._id,
								name: item.name,
							})),
						] as const;
					} catch {
						return [model, []] as const;
					}
				}),
			);
			if (alive) {
				setFetchedOptions(Object.fromEntries(entries) as ReferenceOptionMap);
			}
		})();
		return () => {
			alive = false;
		};
	}, [modelsKey]);

	if (definition.pages.length === 0) {
		return (
			<div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-fg-muted">
				پیش‌نمایش پس از افزودن اولین صفحه نمایش داده می‌شود.
			</div>
		);
	}

	return (
		<FormRenderer
			definition={definition}
			answers={answers}
			onChange={setAnswers}
			referenceOptions={referenceOptions ?? fetchedOptions}
		/>
	);
}
