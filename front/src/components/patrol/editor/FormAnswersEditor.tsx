"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from "react";

import type { AnswerTree, FormDefinition } from "@forms";
import { validateForm } from "@forms";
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

export type FormAnswersEditorHandle = {
  isDirty: () => boolean;
  save: (expectedUpdatedAt: string) => Promise<{ updatedAt?: string } | null>;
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
  const [saveError, setSaveError] = useState<string | null>(null);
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

  const validation = useMemo(
    () =>
      definition
        ? validateForm(definition, answers)
        : { errors: [], warnings: [], blockedPages: [] },
    [definition, answers],
  );

  useImperativeHandle(
    ref,
    () => ({
      isDirty: () => dirty,
      save: async (expectedUpdatedAt: string) => {
        if (!definition || saving) return null;
        if (!dirty) return { updatedAt: expectedUpdatedAt };
        if (validation.errors.length > 0) {
          setSaveError(
            `پاسخ‌های فرم معتبر نیستند: ${validation.errors
              .slice(0, 3)
              .map((issue) => issue.message)
              .join("؛ ")}`,
          );
          return null;
        }
        setSaving(true);
        setSaveError(null);
        try {
          const payload = {
            set: {
              _id: report._id,
              expectedUpdatedAt,
              answers: answers as Record<string, unknown>,
            },
            get: {},
          } as never;
          const response = source === "incident_report"
            ? await reviewUpdateIncidentReportFormAnswers(payload)
            : await reviewUpdateFormAnswers(payload);
          const updated = unwrapApiResponse<{ updatedAt?: string }>(response);
          setSavedJson(JSON.stringify(answers));
          return { updatedAt: updated?.updatedAt };
        } catch (cause) {
          setSaveError(getPatrolErrorMessage(cause));
          return null;
        } finally {
          setSaving(false);
        }
      },
    }),
    [
      answers,
      definition,
      dirty,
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
      {saveError && (
        <div className="mb-3">
          <Notice tone="rose">{saveError}</Notice>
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
            setSaveError(null);
          }}
          referenceOptions={referenceOptions}
          disabled={!canEdit || saving}
          showStatus={false}
        />
      )}
    </PanelCard>
  );
});
