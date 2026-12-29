/**
 * Normalisation for comparing option labels across authored manual items and
 * model records.
 *
 * Persian labels vary by keyboard and editor: Arabic `ي`/`ك` instead of Persian
 * `ی`/`ک`, ZWNJ or stray whitespace, and Latin casing. Deduplicating on a raw
 * string would let two spellings of the same name become two catalog rows.
 */
export const normalizeOptionLabel = (value: string): string =>
	value
		.replace(/ي/g, "ی")
		.replace(/ك/g, "ک")
		.replace(/[\u200b-\u200f\ufeff\s]+/g, "")
		.toLowerCase();
