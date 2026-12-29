"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from "react";

import type { AnswerTree, FormDefinition } from "@forms";
import {
  findNode,
  LEGACY_ACCIDENT_OPTION_ALIASES,
  normalizeLiteralAnswers,
  validateForm,
} from "@forms";
import { getPatrolForm } from "@/app/actions/form_definition/getForPatrol";
import { reviewUpdateFormAnswers } from "@/app/actions/accident/reviewUpdateFormAnswers";
import { reviewUpdateIncidentReportFormAnswers } from "@/app/actions/incident_report/reviewUpdateFormAnswers";
import {
  FormRenderer,
  type ReferenceOptionMap,
} from "@/components/org/forms/FormRenderer";
import { Notice, PanelCard } from "@/components/patrol/ui";
import { getPatrolErrorMessage, unwrapApiResponse } from "@/utils/api-response";
import type { ReportDetailDoc, ReportSource } from "@/types/report-detail";

export type FormAnswersSaveFailure = {
  message: string;
  details?: string[];
};

export type FormAnswersSaveResult =
  | { ok: true; updatedAt?: string }
  | { ok: false; failure: FormAnswersSaveFailure };

export type FormAnswersEditorHandle = {
  isDirty: () => boolean;
  save: (expectedUpdatedAt: string) => Promise<FormAnswersSaveResult>;
};

const FIELD_LOCK_MESSAGE =
  "ویرایش فیلدهای گزارش فقط در وضعیت «در حال بررسی» امکان‌پذیر است";

export const FormAnswersEditor = forwardRef<
  FormAnswersEditorHandle,
  {
    report: ReportDetailDoc;
    source: ReportSource;
    organizationId?: string;
    canEdit: boolean;
    onDirtyChange: (dirty: boolean) => void;
  }
>(function FormAnswersEditor(
  { report, source, organizationId, canEdit, onDirtyChange },
  ref,
) {
  const formDefinitionId = report.form_definition_id;
  const [definition, setDefinition] = useState<FormDefinition | undefined>();
  const [referenceOptions, setReferenceOptions] = useState<
    ReferenceOptionMap | undefined
  >();
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [answers, setAnswers] = useState<AnswerTree>(
    () => (report.form_answers ?? {}) as AnswerTree,
  );
  const [savedJson, setSavedJson] = useState(() =>
    JSON.stringify(report.form_answers ?? {})
  );
  const [saveFailure, setSaveFailure] = useState<FormAnswersSaveFailure | null>(
    null,
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!formDefinitionId) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    const orgId = organizationId ?? report.organization?._id;
    void getPatrolForm({
      set: {
        formKind: source,
        definitionId: formDefinitionId,
        ...(orgId ? { orgId } : {}),
      } as never,
    })
      .then((result) => {
        if (cancelled) return;
        if (!result.success || !result.body?.form) {
          setLoadError(true);
          return;
        }
        setDefinition(result.body.form.definition as FormDefinition);
        setReferenceOptions(result.body.options);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [formDefinitionId, organizationId, report.organization?._id, source]);

  const dirty = useMemo(
    () => JSON.stringify(answers) !== savedJson,
    [answers, savedJson],
  );

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    return () => onDirtyChange(false);
  }, [onDirtyChange]);

  const normalizedAnswers = useMemo(
    () =>
      definition
        ? normalizeLiteralAnswers(
            definition,
            answers,
            LEGACY_ACCIDENT_OPTION_ALIASES,
          )
        : answers,
    [definition, answers],
  );

  const validation = useMemo(
    () =>
      definition
        ? validateForm(definition, normalizedAnswers)
        : { errors: [], warnings: [], blockedPages: [] },
    [definition, normalizedAnswers],
  );

  useImperativeHandle(
    ref,
    () => ({
      isDirty: () => dirty,
      save: async (expectedUpdatedAt: string): Promise<FormAnswersSaveResult> => {
        if (!definition) {
          const failure = {
            message: "تعریف فرم در دسترس نیست و امکان ذخیره پاسخ‌ها وجود ندارد.",
          };
          setSaveFailure(failure);
          return { ok: false, failure };
        }
        if (saving) {
          const failure = { message: "ذخیره پاسخ‌های فرم در حال انجام است." };
          setSaveFailure(failure);
          return { ok: false, failure };
        }
        if (!dirty) return { ok: true, updatedAt: expectedUpdatedAt };
        if (validation.errors.length > 0) {
          const details = validation.errors.map((issue) => {
            const node = findNode(definition, issue.nodeKey);
            const label =
              (node as { label?: string } | undefined)?.label || issue.nodeKey;
            return `${label}: ${issue.message}`;
          });
          const failure: FormAnswersSaveFailure = {
            message: `پاسخ‌های فرم معتبر نیستند (${validation.errors.length.toLocaleString("fa-IR")} مورد).`,
            details,
          };
          setSaveFailure(failure);
          return { ok: false, failure };
        }
        setSaving(true);
        setSaveFailure(null);
        try {
          const payload = {
            set: {
              _id: report._id,
              expectedUpdatedAt,
              answers: normalizedAnswers as Record<string, unknown>,
            },
            get: {},
          } as never;
          const response = source === "incident_report"
            ? await reviewUpdateIncidentReportFormAnswers(payload)
            : await reviewUpdateFormAnswers(payload);
          const updated = unwrapApiResponse<{ updatedAt?: string }>(response);
          setAnswers(normalizedAnswers);
          setSavedJson(JSON.stringify(normalizedAnswers));
          return { ok: true, updatedAt: updated?.updatedAt };
        } catch (cause) {
          const failure = { message: getPatrolErrorMessage(cause) };
          setSaveFailure(failure);
          return { ok: false, failure };
        } finally {
          setSaving(false);
        }
      },
    }),
    [
      definition,
      dirty,
      normalizedAnswers,
      report._id,
      saving,
      source,
      validation.errors,
    ],
  );

  if (!formDefinitionId) {
    return (
      <PanelCard>
        <h2 className="mb-3 text-sm font-semibold text-fg">پاسخ‌های فرم</h2>
        <p className="text-xs text-fg-faint">
          این گزارش از طریق فرم ثبت نشده است.
        </p>
      </PanelCard>
    );
  }

  return (
    <PanelCard>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-fg">
          {report.form_title || "پاسخ‌های فرم"}
          {report.form_version ? (
            <span className="mr-2 text-[10px] font-normal text-fg-faint">
              نسخه {report.form_version}
            </span>
          ) : null}
        </h2>
        {saving && (
          <span className="text-[11px] text-fg-faint">در حال ذخیره…</span>
        )}
      </div>

      {!canEdit && (
        <div className="mb-3">
          <Notice tone="amber">{FIELD_LOCK_MESSAGE}</Notice>
        </div>
      )}
      {saveFailure && (
        <div className="mb-3">
          <Notice tone="rose">
            <p>{saveFailure.message}</p>
            {saveFailure.details && saveFailure.details.length > 0 && (
              <ul className="mt-1 max-h-40 list-disc space-y-0.5 overflow-y-auto pr-5 text-[11px] leading-5">
                {saveFailure.details.map((detail, index) => (
                  <li key={`${index}-${detail}`}>{detail}</li>
                ))}
              </ul>
            )}
          </Notice>
        </div>
      )}

      {loading ? (
        <p className="text-xs text-fg-faint">در حال دریافت تعریف فرم…</p>
      ) : loadError ? (
        <p className="text-xs text-fg-faint">
          تعریف فرم این گزارش در دسترس نیست.
        </p>
      ) : !definition ? (
        <p className="text-xs text-fg-faint">
          تعریف فرم این گزارش یافت نشد.
        </p>
      ) : (
        <FormRenderer
          definition={definition}
          answers={answers}
          onChange={(next) => {
            setAnswers(next);
            setSaveFailure(null);
          }}
          referenceOptions={referenceOptions}
          attachments={report.attachments}
          disabled={!canEdit || saving}
          showStatus={false}
        />
      )}
    </PanelCard>
  );
});
