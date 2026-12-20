import type { FormDefinition } from '@forms';

import { qaAccidentFormDefinition } from './qa-accident-form';

/**
 * The accident form the app falls back to when an organization has not authored
 * one.
 *
 * Why this exists: `form_definition.getForPatrol` returns `form: null` when the
 * officer's organization has no active accident form, and the backend enforces
 * that at most one exists. A null form must therefore never dead-end an officer —
 * product invariant 2 says offline (or unconfigured) must still allow incident
 * creation. So the app carries a definition of its own and renders it through the
 * same `/incident/form` screen, the same engine, and the same validation.
 *
 * Why it is derived from `qa-accident-form` rather than written separately: that
 * definition is the engine's acceptance test — 48 assertions covering pages,
 * conditions, cascades, nested repeatables, plate variants, option narrowing and
 * reference sources. Duplicating it would mean two accident forms to keep in step,
 * and the copy is the one nobody tests. Deriving keeps the shipped artifact covered
 * by the tests that already exist.
 *
 * It is also deliberately offline-first: every option list is literal, so the form
 * renders with no network at all. A `reference` field needs the server to resolve
 * its options, which a bundled form cannot rely on.
 */

/** A stable, obviously-synthetic id so the app can reference this form. */
export const DEFAULT_ACCIDENT_FORM_ID = '000000000000000000000000';

export const DEFAULT_ACCIDENT_FORM_TITLE = 'فرم استاندارد تصادف';
export const DEFAULT_ACCIDENT_FORM_ICON = 'car';

/**
 * Bumped alongside `qa-accident-form`'s structure so a draft captured against an
 * older bundled form can be told apart from one captured against the current one.
 *
 * `2`: the traffic/emergency step was removed and road-equipment damage became an
 * unconditional page of its own, so a v1 draft can carry answers (`traffic`,
 * `emergency`, `driver_health`) that this build no longer renders. They are
 * preserved untouched and simply ignored — a report in progress must never be
 * damaged by the form moving on under it.
 *
 * `3`: option values moved from Persian literals to the spec's exact data keys
 * (`property`, `vehicle_pedestrian`, `outbound`, …) and legacy damage card keys
 * were replaced by the catalog-backed card. A v2 draft carrying the old literals
 * is rejected by option membership rather than silently accepted as a new key,
 * while unknown keys remain preserved.
 */
export const DEFAULT_ACCIDENT_FORM_VERSION = 3;

export const DEFAULT_ACCIDENT_FORM_SCHEMA_VERSION = 1;

export const defaultAccidentForm: FormDefinition = {
	...qaAccidentFormDefinition,
	name: DEFAULT_ACCIDENT_FORM_TITLE,
};

/** The shape `/incident/form` expects back from `getForPatrol`. */
export const defaultAccidentFormPayload = (): {
	form: {
		_id: string;
		name: string;
		description?: string;
		form_kind: 'accident';
		icon: string;
		schema_version: number;
		definition: FormDefinition;
	};
	options: Record<string, unknown[]>;
	version: { version: number };
} => ({
	form: {
		_id: DEFAULT_ACCIDENT_FORM_ID,
		name: DEFAULT_ACCIDENT_FORM_TITLE,
		description: 'فرم پیش‌فرض برنامه؛ تا زمانی که سازمان فرم تصادفی بسازد استفاده می‌شود.',
		form_kind: 'accident',
		icon: DEFAULT_ACCIDENT_FORM_ICON,
		schema_version: DEFAULT_ACCIDENT_FORM_SCHEMA_VERSION,
		definition: defaultAccidentForm,
	},
	// Every option in the bundled form is literal, so there is nothing to resolve.
	options: {},
	version: { version: DEFAULT_ACCIDENT_FORM_VERSION },
});

/** Whether a form id refers to the bundled default rather than a stored one. */
export const isDefaultAccidentForm = (formId?: string | null): boolean =>
	formId === DEFAULT_ACCIDENT_FORM_ID;
