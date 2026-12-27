"use client";

/**
 * Live preview.
 *
 * Renders the definition with the *real* shared engine through the same
 * interactive renderer the review editor uses, so what an org admin sees while
 * authoring is exactly what an officer gets. A separate preview implementation
 * would inevitably drift from the engine and quietly mislead.
 */

import { useState } from "react";
import type { AnswerTree, FormDefinition } from "@forms";
import { FormRenderer } from "./FormRenderer";

export function LivePreview({
	definition,
	referenceOptions,
}: {
	definition: FormDefinition;
	referenceOptions?: Record<string, Array<{ _id: string; name: string }>>;
}) {
	const [answers, setAnswers] = useState<AnswerTree>({});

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
			referenceOptions={referenceOptions}
		/>
	);
}
