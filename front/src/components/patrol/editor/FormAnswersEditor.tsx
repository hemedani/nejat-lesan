"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";

import type { AnswerTree } from "@forms";
import {
  findNode,
  LEGACY_ACCIDENT_OPTION_ALIASES,
  normalizeLiteralAnswers,
  validateForm,
} from "@forms";
import { reviewUpdateFormAnswers } from "@/app/actions/accident/reviewUpdateFormAnswers";
import { reviewUpdateIncidentReportFormAnswers } from "@/app/actions/incident_report/reviewUpdateFormAnswers";
import {
  FormRenderer,
  type ReferenceOptionMap,
} from "@/components/org/forms/FormRenderer";
import { Notice, PanelCard } from "@/components/patrol/ui";
import {
  useReportForm,
  type ReportFormState,
} from "@/services/report-form";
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
    /** Form state already resolved by the page; the editor resolves its own when omitted. */
    formState?: ReportFormState;
    /** Non-editor surfaces (patrol / employee views): hide the edit-lock notice. */
    readOnly?: boolean;
  }
>(function FormAnswersEditor(
  {
    report,
    source,
    organizationId,
    canEdit,
    onDirtyChange,
    formState,
    readOnly = false,
  },
  ref,
) {
  const own = useReportForm(
    formState ? null : { report, source, organizationId },
  );
  const state = formState ?? own;
  const form = state.form;
  const definition = form?.definition;
  const referenceOptions = form?.referenceOptions as
    | ReferenceOptionMap
    | undefined;

  const [answers, setAnswers] = useState<AnswerTree>(
    () =>
      (form?.answers ?? report.form_answers ?? {}) as AnswerTree,
  );
  const [savedJson, setSavedJson] = useState(() =>
    JSON.stringify(form?.answers ?? report.form_answers ?? {})
  );
  const [saveFailure, setSaveFailure] = useState<FormAnswersSaveFailure | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [validationShown, setValidationShown] = useState(false);
  const syncedRef = useRef<string | null>(null);

  // Seed the editor from the resolved form once: stored `form_answers` for a
  // form-filed report, or the reconstructed tree for a legacy report. Doing it
  // in one guarded effect keeps a later parent re-render from discarding edits.
  const syncKey = form
    ? `${report._id}:${form.meta._id}:${form.meta.version ?? ""}`
    : null;
  useEffect(() => {
    if (!form || !syncKey || syncedRef.current === syncKey) return;
    syncedRef.current = syncKey;
    setAnswers(form.answers);
    setSavedJson(JSON.stringify(form.answers));
    setSaveFailure(null);
    setValidationShown(false);
  }, [form, syncKey]);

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
        setValidationShown(true);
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

  if (!form || !definition) {
    return (
      <PanelCard>
        <h2 className="mb-3 text-sm font-semibold text-fg">پاسخ‌های فرم</h2>
        {state.loading ? (
          <p className="text-xs text-fg-faint">در حال دریافت تعریف فرم…</p>
        ) : (
          <p className="text-xs text-fg-faint">
            {report.form_definition_id
              ? "تعریف فرم این گزارش در دسترس نیست."
              : "این گزارش از طریق فرم ثبت نشده است."}
          </p>
        )}
      </PanelCard>
    );
  }

  const title = report.form_title || form.meta.name || "پاسخ‌های فرم";
  const version = report.form_version ?? form.meta.version;

  return (
    <PanelCard>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-fg">
          {title}
          {version ? (
            <span className="mr-2 text-[10px] font-normal text-fg-faint">
              نسخه {version}
            </span>
          ) : null}
        </h2>
        {saving && (
          <span className="text-[11px] text-fg-faint">در حال ذخیره…</span>
        )}
      </div>

      {!canEdit && !readOnly && (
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
        showErrors={canEdit && !readOnly && (!form.derived || validationShown)}
      />
    </PanelCard>
  );
});
