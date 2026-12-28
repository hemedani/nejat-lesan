"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { reviewUpdate } from "@/app/actions/accident/reviewUpdate";
import { reviewUpdateIncidentReport } from "@/app/actions/incident_report/reviewUpdate";
import { Button } from "@/components/atoms/Button";
import { Notice } from "@/components/patrol/ui";
import { ReportDetail } from "@/components/patrol/ReportDetail";
import type {
  FormAnswersEditorHandle,
  FormAnswersSaveFailure,
} from "@/components/patrol/editor/FormAnswersEditor";
import { ReviewExportBar } from "@/components/patrol/editor/ReviewExportBar";
import { CaseAdminModal } from "@/components/patrol/admin/CaseAdminModal";
import { useAuth } from "@/context/AuthContext";
import {
  useEditorLookups,
  type EditorLookups,
} from "@/components/patrol/editor/lookups";
import {
  getPatrolErrorMessage,
  unwrapApiResponse,
} from "@/utils/api-response";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import { letterCanOpen } from "@/utils/review-letter";
import { ADMIN_MESSAGES, formatAuditTime, isAdminLevel } from "@/utils/review-admin";
import {
  buildReviewPatch,
  cloneReportForDraft,
  locationScopeDirty,
  locationScopePatch,
  restoreLocationScope,
  reviewDiff,
  reviewDraftError,
  reviewFieldEditable,
  reviewOfficeEditable,
  validateLocationDraft,
  type ReviewDiffRow,
} from "@/utils/review-edit";
import type { ReportDetailDoc, ReportSource } from "@/types/report-detail";
import { useScrollLock } from "@/hooks/useScrollLock";

const LOCATION_LOCKED_MESSAGE =
  "اصلاح موقعیت مکانی در وضعیت فعلی پرونده مجاز نیست.";

export type ReviewEditorController = {
  source: ReportSource;
  baseline: ReportDetailDoc;
  draft: ReportDetailDoc;
  canEditFields: boolean;
  canEditOffice: boolean;
  lookups: EditorLookups;
  update: (updater: (draft: ReportDetailDoc) => ReportDetailDoc) => void;
  saveFirst: () => Promise<boolean>;
  saveLocation: () => Promise<boolean>;
  cancelLocation: () => void;
  locationDirty: boolean;
  locationEditing: boolean;
  setLocationEditing: (editing: boolean) => void;
  locationError: string | null;
  answersDirty: boolean;
  dirty: boolean;
  saving: boolean;
  openSaveConfirm: () => void;
  formAnswersRef: RefObject<FormAnswersEditorHandle | null>;
  onAnswersDirtyChange: (dirty: boolean) => void;
};

export function ReviewCaseEditor({
  report,
  source,
  organizationId,
  archived,
  archiveInfo,
  onRefresh,
}: {
  report: ReportDetailDoc;
  source: ReportSource;
  organizationId?: string;
  /** Superadmin archive state: locks editing and hides the letter action. */
  archived?: boolean;
  archiveInfo?: { reason?: string; by?: string; at?: string } | null;
  onRefresh: () => Promise<void> | void;
}) {
  const { userLevel } = useAuth();
  const isAdmin = isAdminLevel(userLevel);
  const locked = Boolean(archived);
  const [adminOpen, setAdminOpen] = useState(false);
  const [draft, setDraft] = useState<ReportDetailDoc>(() =>
    cloneReportForDraft(report)
  );
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmFailure, setConfirmFailure] =
    useState<FormAnswersSaveFailure | null>(null);
  const [locationEditing, setLocationEditingState] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [answersDirty, setAnswersDirty] = useState(false);
  const formAnswersRef = useRef<FormAnswersEditorHandle | null>(null);
  const onAnswersDirtyChange = useCallback((dirty: boolean) => {
    setAnswersDirty(dirty);
  }, []);
  const savingRef = useRef(false);
  const lookups = useEditorLookups();

  const patch = useMemo(
    () => buildReviewPatch(source, report, draft),
    [source, report, draft],
  );
  const dirty = Object.keys(patch).length > 0 || answersDirty;
  const diff = useMemo(
    () => reviewDiff(source, report, draft),
    [source, report, draft],
  );
  const canEditFields = !locked && reviewFieldEditable(report.review_status);
  const canEditOffice = !locked && reviewOfficeEditable(report.review_status);
  const locationDirty = useMemo(
    () => locationScopeDirty(source, report, draft),
    [source, report, draft],
  );

  const dialogOpen = confirmOpen || compareOpen || cancelOpen;
  useScrollLock(dialogOpen);

  useEffect(() => {
    if (!dialogOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setConfirmOpen(false);
      setConfirmFailure(null);
      setCompareOpen(false);
      setCancelOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dialogOpen]);

  const update = useCallback(
    (updater: (draft: ReportDetailDoc) => ReportDetailDoc) => {
      setDraft((current) => updater(current));
      setFormError(null);
      setLocationError(null);
    },
    [],
  );

  useEffect(() => {
    if (locationEditing && !canEditFields) {
      setLocationEditingState(false);
    }
  }, [canEditFields, locationEditing]);

  const setLocationEditing = useCallback(
    (editing: boolean) => {
      if (editing && !canEditFields) return;
      if (editing) setLocationError(null);
      setLocationEditingState(editing);
    },
    [canEditFields],
  );

  const sendPatch = useCallback(async (): Promise<boolean> => {
    if (savingRef.current) return false;
    if (locked) {
      const failure = { message: ADMIN_MESSAGES.archiveLocked };
      setError(failure.message);
      setConfirmFailure(failure);
      return false;
    }
    const answersDirtyNow = formAnswersRef.current?.isDirty() ?? answersDirty;
    const hasPatch = Object.keys(patch).length > 0;
    if (!hasPatch && !answersDirtyNow) {
      const failure = { message: "هیچ تغییری برای ذخیره وجود ندارد" };
      setFormError(failure.message);
      setConfirmFailure(failure);
      return false;
    }
    if (hasPatch) {
      const validationError = reviewDraftError(source, report, draft);
      if (validationError) {
        setFormError(validationError);
        setConfirmFailure({ message: validationError });
        return false;
      }
    }
    setFormError(null);
    setError(null);
    setConfirmFailure(null);
    savingRef.current = true;
    setSaving(true);
    let expectedUpdatedAt = report.updatedAt ?? "";
    let answersSaved = false;
    try {
      if (answersDirtyNow) {
        const result = await formAnswersRef.current?.save(expectedUpdatedAt);
        if (!result) {
          const failure = { message: "ذخیره پاسخ‌های فرم انجام نشد." };
          setFormError(failure.message);
          setConfirmFailure(failure);
          return false;
        }
        if (!result.ok) {
          setFormError(result.failure.message);
          setConfirmFailure(result.failure);
          return false;
        }
        expectedUpdatedAt = result.updatedAt ?? expectedUpdatedAt;
        answersSaved = true;
        if (!hasPatch) {
          await onRefresh();
          return true;
        }
      }
      const payload = {
        set: {
          _id: report._id,
          expectedUpdatedAt,
          patch,
        },
        get: {},
      } as never;
      const response = source === "incident_report"
        ? await reviewUpdateIncidentReport(payload)
        : await reviewUpdate(payload);
      unwrapApiResponse(response);
      await onRefresh();
      return true;
    } catch (cause) {
      const message = getPatrolErrorMessage(cause);
      setError(message);
      setConfirmFailure({ message });
      if (answersSaved) await onRefresh();
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [answersDirty, draft, locked, onRefresh, patch, report, source]);

  const saveFirst = useCallback(() => sendPatch(), [sendPatch]);

  const saveLocation = useCallback(async (): Promise<boolean> => {
    if (savingRef.current) return false;
    if (locked) {
      setLocationError(ADMIN_MESSAGES.archiveLocked);
      return false;
    }
    if (!canEditFields) {
      setLocationError(LOCATION_LOCKED_MESSAGE);
      return false;
    }
    const validationError = validateLocationDraft(source, draft);
    if (validationError) {
      setLocationError(validationError);
      return false;
    }
    const scopedPatch = locationScopePatch(source, report, draft);
    if (!Object.keys(scopedPatch).length) {
      setLocationError("تغییری برای ذخیره وجود ندارد.");
      return false;
    }
    setLocationError(null);
    savingRef.current = true;
    setSaving(true);
    try {
      const payload = {
        set: {
          _id: report._id,
          expectedUpdatedAt: report.updatedAt ?? "",
          patch: scopedPatch,
        },
        get: {},
      } as never;
      const response = source === "incident_report"
        ? await reviewUpdateIncidentReport(payload)
        : await reviewUpdate(payload);
      unwrapApiResponse(response);
      setLocationEditingState(false);
      toast.success("موقعیت جدید ذخیره شد.");
      await onRefresh();
      return true;
    } catch (cause) {
      setLocationError(getPatrolErrorMessage(cause));
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [canEditFields, draft, locked, onRefresh, report, source]);

  const cancelLocation = useCallback(() => {
    setDraft((current) =>
      restoreLocationScope(source, report, current)
    );
    setLocationEditingState(false);
    setLocationError(null);
    toast.success("تغییرات ذخیره‌نشده موقعیت لغو شد.");
  }, [report, source]);

  const openConfirm = () => {
    const answersDirtyNow = formAnswersRef.current?.isDirty() ?? answersDirty;
    if (!Object.keys(patch).length && !answersDirtyNow) {
      setFormError("هیچ تغییری برای ذخیره وجود ندارد");
      return;
    }
    if (Object.keys(patch).length) {
      const validationError = reviewDraftError(source, report, draft);
      if (validationError) {
        setFormError(validationError);
        return;
      }
    }
    setFormError(null);
    setError(null);
    setConfirmFailure(null);
    setConfirmOpen(true);
  };

  const saveConfirmed = async () => {
    const saved = await sendPatch();
    if (saved) setConfirmOpen(false);
  };

  const discardChanges = () => {
    setDraft(cloneReportForDraft(report));
    setFormError(null);
    setError(null);
    setCancelOpen(false);
  };

  const controller: ReviewEditorController = {
    source,
    baseline: report,
    draft,
    canEditFields,
    canEditOffice,
    lookups,
    update,
    saveFirst,
    saveLocation,
    cancelLocation,
    locationDirty,
    locationEditing,
    setLocationEditing,
    locationError,
    answersDirty,
    dirty,
    saving,
    openSaveConfirm: openConfirm,
    formAnswersRef,
    onAnswersDirtyChange,
  };

  return (
    <div>
      <section className="mb-4 rounded-2xl border border-line bg-surface/75 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-fg">ویرایش پرونده</h2>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] ${
                dirty
                  ? "tint-amber border-tint-border bg-tint-soft text-tint-fg"
                  : "border-line bg-surface-sunken text-fg-muted"
              }`}
            >
              {dirty ? "تغییرات ذخیره‌نشده" : "بدون تغییر"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!locked && letterCanOpen(report, source) && (
              <Link
                href={patrolManagerRoutes.insuranceLetter([report._id])}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-brand-border bg-brand-soft px-3 py-2 text-xs font-semibold text-brand-fg transition-colors hover:bg-surface-hover"
              >
                تهیه نامه بیمه
              </Link>
            )}
            {isAdmin && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAdminOpen(true)}
              >
                مدیریت پرونده
              </Button>
            )}
            <Button
              variant="neutral"
              size="sm"
              disabled={saving || locked}
              onClick={() => {
                setFormError(null);
                setCompareOpen(true);
              }}
            >
              مقایسه با نسخه ذخیره‌شده
            </Button>
            <Button
              size="sm"
              disabled={!dirty || saving || locked}
              loading={saving && confirmOpen}
              onClick={openConfirm}
            >
              ذخیره تغییرات
            </Button>
            <Button
              variant="neutral"
              size="sm"
              disabled={!dirty || saving || locked}
              onClick={() => setCancelOpen(true)}
            >
              انصراف از تغییرات
            </Button>
            <ReviewExportBar report={report} source={source} />
          </div>
        </div>

        <div className="mt-3 space-y-2">
          {locked ? (
            <Notice tone="amber">
              {ADMIN_MESSAGES.archiveLocked}
              {archiveInfo?.reason ? ` دلیل: ${archiveInfo.reason}` : ""}
              {archiveInfo?.by ? ` · ثبت‌کننده: ${archiveInfo.by}` : ""}
              {archiveInfo?.at
                ? ` · ${formatAuditTime(archiveInfo.at)}`
                : ""}
            </Notice>
          ) : (
            !canEditFields && !canEditOffice && (
              <Notice tone="amber">
                این پرونده در وضعیت فعلی قابل ویرایش نیست؛ فقط مشاهده و اقدامات
                بررسی در دسترس است.
              </Notice>
            )
          )}
          {formError && <Notice tone="rose">{formError}</Notice>}
          {error && <Notice tone="rose">{error}</Notice>}
        </div>
      </section>

      <ReportDetail
        report={draft}
        source={source}
        organizationId={organizationId}
        manager
        archived={locked}
        archiveInfo={archiveInfo}
        onRefresh={onRefresh}
        editor={controller}
      />

      {confirmOpen && (
        <div
          className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="تأیید ذخیره تغییرات"
        >
          <div className="max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <h3 className="mb-4 text-lg font-bold text-fg">
              تأیید ذخیره تغییرات
            </h3>
            {answersDirty && (
              <div className="mb-3">
                <Notice tone="amber">
                  پاسخ‌های فرم نیز همراه با تغییرات ذخیره می‌شوند.
                </Notice>
              </div>
            )}
            <DiffTable rows={diff} />
            {confirmFailure && (
              <div className="mt-4">
                <Notice tone="rose">
                  <p className="font-medium">{confirmFailure.message}</p>
                  {confirmFailure.details &&
                    confirmFailure.details.length > 0 && (
                      <ul className="mt-1 max-h-40 list-disc space-y-0.5 overflow-y-auto pr-5 text-[11px] leading-5">
                        {confirmFailure.details.map((detail, index) => (
                          <li key={`${index}-${detail}`}>{detail}</li>
                        ))}
                      </ul>
                    )}
                </Notice>
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button
                variant="neutral"
                disabled={saving}
                onClick={() => {
                  setConfirmOpen(false);
                  setConfirmFailure(null);
                }}
              >
                انصراف
              </Button>
              <Button
                disabled={saving}
                loading={saving}
                onClick={() => void saveConfirmed()}
              >
                ذخیره تغییرات
              </Button>
            </div>
          </div>
        </div>
      )}

      {compareOpen && (
        <div
          className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="مقایسه با نسخه ذخیره‌شده"
        >
          <div className="max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <h3 className="mb-4 text-lg font-bold text-fg">
              مقایسه با نسخه ذخیره‌شده
            </h3>
            <DiffTable rows={diff} />
            <div className="mt-4 flex justify-end">
              <Button variant="neutral" onClick={() => setCompareOpen(false)}>
                بازگشت به ویرایش
              </Button>
            </div>
          </div>
        </div>
      )}

      {isAdmin && (
        <CaseAdminModal
          isOpen={adminOpen}
          onClose={() => setAdminOpen(false)}
          reportId={report._id}
          source={source}
          reportNumber={report.report_id}
          reviewStatus={report.review_status}
          archived={locked}
          archiveInfo={archiveInfo}
          onChanged={onRefresh}
        />
      )}

      {cancelOpen && (
        <div
          className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="تغییرات ذخیره‌نشده کنار گذاشته شوند؟"
        >
          <div className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <h3 className="mb-2 text-lg font-bold text-fg">
              تغییرات ذخیره‌نشده کنار گذاشته شوند؟
            </h3>
            <p className="text-sm leading-6 text-fg-muted">
              تغییرات فعلی از بین می‌روند و نسخه ذخیره‌شده نمایش داده می‌شود.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="neutral" onClick={() => setCancelOpen(false)}>
                بازگشت
              </Button>
              <Button variant="danger" onClick={discardChanges}>
                کنار گذاشتن تغییرات
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DiffTable({ rows }: { rows: ReviewDiffRow[] }) {
  if (!rows.length) {
    return (
      <p className="text-sm text-fg-faint">
        تغییری نسبت به نسخه ذخیره‌شده وجود ندارد.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-right text-xs">
        <thead className="bg-surface-sunken text-fg-muted">
          <tr>
            <th className="px-3 py-2 font-medium">فیلد</th>
            <th className="px-3 py-2 font-medium">قبل</th>
            <th className="px-3 py-2 font-medium">بعد</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.key}>
              <td className="px-3 py-2 text-fg-muted">{row.label}</td>
              <td className="break-words px-3 py-2 text-fg">{row.before}</td>
              <td className="break-words px-3 py-2 text-fg">{row.after}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
