"use client";

import { useEffect, useState } from "react";
import type { AnswerTree, FormDefinition } from "@forms";
import type { PatrolFormPayload } from "@/app/actions/form_definition/getForPatrol";
import type { ReferenceOptionMap } from "@/components/org/forms/FormRenderer";
import { loadPatrolForm } from "@/services/patrol-form-cache";
import { buildReportAnswers } from "@/services/report-form-answers";
import type { ReportDetailDoc, ReportSource } from "@/types/report-detail";

export { buildReportAnswers };

/**
 * One form definition + initial answers for a report detail page.
 *
 * A report filed through the form engine carries `form_definition_id` and
 * `form_answers`, so its tabs are rendered from its own definition. Older
 * accident reports predate that: they have no definition id and no answer tree,
 * only typed fields (`date_of_accident`, `travel_direction`, relations, …) and
 * possibly `dynamic_answers` snapshot rows. Rendering those with a different
 * component tree made two report pages look like two different products.
 *
 * So every report resolves to a form:
 * - a report with `form_definition_id` uses that exact definition (archived or
 *   not) and its stored `form_answers`;
 * - a legacy report resolves the organization's **active** accident form and
 *   reconstructs an answer tree from `dynamic_answers` (mapped onto the active
 *   options) and, where still empty, from the typed fields it already carries.
 *
 * The page then renders the same tabbed `FormRenderer` for all of them.
 */

export type ResolvedReportForm = {
  payload: PatrolFormPayload;
  definition: FormDefinition;
  referenceOptions: ReferenceOptionMap;
  meta: {
    _id: string;
    name: string;
    version?: number;
    icon?: string;
  };
  /** The tree the editor/overview starts from (stored or reconstructed). */
  answers: AnswerTree;
  /** True when the report had no form definition of its own. */
  derived: boolean;
};

export type ReportFormState = {
  loading: boolean;
  form?: ResolvedReportForm;
};

/** Resolve the form definition + starting answers for a report. */
export async function resolveReportForm({
  report,
  source,
  organizationId,
}: {
  report: ReportDetailDoc;
  source: ReportSource;
  organizationId?: string;
}): Promise<ResolvedReportForm | undefined> {
  const boundId = report.form_definition_id;
  // Only accidents have a single active org form to fall back to. An
  // `incident_report` has many active forms (one per incident type), so a
  // legacy one without a definition id must not be guessed onto one of them.
  if (!boundId && source !== "accident") return undefined;

  const orgId = organizationId ?? report.organization?._id;
  const payload = await loadPatrolForm({
    formKind: source,
    ...(boundId ? { definitionId: boundId } : {}),
    ...(orgId ? { orgId } : {}),
    ...(!orgId && report.road?._id ? { roadId: report.road._id } : {}),
  });
  if (!payload?.form) return undefined;

  const definition = payload.form.definition as FormDefinition;
  const referenceOptions = (payload.options ?? {}) as ReferenceOptionMap;
  const answers = buildReportAnswers({
    report,
    definition,
    referenceOptions,
    bound: Boolean(boundId),
  });

  return {
    payload,
    definition,
    referenceOptions,
    meta: {
      _id: payload.form._id,
      name: payload.form.name,
      version: payload.version?.version,
      icon: payload.form.icon,
    },
    answers,
    derived: !boundId,
  };
}

/**
 * React wrapper around `resolveReportForm`.
 *
 * Pass `null` to skip resolution (a parent already resolved the form and
 * handed its state down).
 */
export function useReportForm(
  args: {
    report: ReportDetailDoc;
    source: ReportSource;
    organizationId?: string;
  } | null,
): ReportFormState {
  const report = args?.report ?? null;
  const source = args?.source;
  const organizationId = args?.organizationId;
  const shouldResolve = Boolean(
    report && source && (report.form_definition_id || source === "accident"),
  );
  const [state, setState] = useState<ReportFormState>(() => ({
    loading: shouldResolve,
  }));

  useEffect(() => {
    if (!report || !source || !shouldResolve) {
      setState((previous) =>
        previous.loading || previous.form ? { loading: false } : previous
      );
      return;
    }
    let cancelled = false;
    setState((previous) => (previous.loading ? previous : { loading: true }));
    void resolveReportForm({ report, source, organizationId })
      .then((form) => {
        if (!cancelled) setState({ loading: false, form });
      })
      .catch(() => {
        if (!cancelled) setState({ loading: false });
      });
    return () => {
      cancelled = true;
    };
  }, [report, source, organizationId, shouldResolve]);

  return state;
}
