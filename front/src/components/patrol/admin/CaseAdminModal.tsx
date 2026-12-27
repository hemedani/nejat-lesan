"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";

import {
  archiveReport,
  renumberReport,
  restoreReport,
  suggestReportNumber,
  type AdminNumberSuggestion,
} from "@/app/actions/incident_report/admin";
import { reviewReport } from "@/app/actions/accident/reviewReport";
import { reviewIncidentReport } from "@/app/actions/incident_report/reviewReport";
import { reviewProjection } from "@/services/patrol-projections";
import { unwrapApiResponse } from "@/utils/api-response";
import { Button } from "@/components/atoms/Button";
import { DarkModal } from "@/components/patrol/DarkModal";
import { Notice } from "@/components/patrol/ui";
import { getPatrolErrorMessage } from "@/utils/api-response";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import { reviewStatusMeta } from "@/utils/patrol-status";
import {
  ADMIN_MESSAGES,
  archiveReasonError,
  formatAuditTime,
  renumberError,
  toAsciiDigits,
} from "@/utils/review-admin";
import type { ReportSource } from "@/types/report-detail";
import type { ReviewStatus } from "@/types/patrol";
import {
  ADMIN_INPUT_CLASS,
  AdminField,
} from "./shared";

type Busy = "renumber" | "archive" | "restore" | "reviewRestore" | null;

/**
 * FR-019 «مدیریت پرونده» modal on the case page.
 *
 * Archived cases only offer restore; active cases offer exceptional renumber
 * (prefilled from the server suggestion) and archive. Both mutations require a
 * reason and are recorded in the audit stream.
 */
export function CaseAdminModal({
  isOpen,
  onClose,
  reportId,
  source,
  reportNumber,
  reviewStatus,
  archived,
  archiveInfo,
  onChanged,
}: {
  isOpen: boolean;
  onClose: () => void;
  reportId: string;
  source: ReportSource;
  reportNumber?: string;
  reviewStatus?: string;
  archived?: boolean;
  archiveInfo?: { reason?: string; by?: string; at?: string } | null;
  onChanged: () => Promise<void> | void;
}) {
  const [currentNumber, setCurrentNumber] = useState(reportNumber ?? "");
  const [nextNumber, setNextNumber] = useState("");
  const [suggestion, setSuggestion] = useState<AdminNumberSuggestion | null>(
    null,
  );
  const [suggestionLoading, setSuggestionLoading] = useState(false);
  const [renumberReason, setRenumberReason] = useState("");
  const [archiveReason, setArchiveReason] = useState("");
  const [restoreReason, setRestoreReason] = useState("");
  const [renumberFormError, setRenumberFormError] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [reviewRestoreError, setReviewRestoreError] = useState<string | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setNextNumber("");
    setSuggestion(null);
    setRenumberReason("");
    setArchiveReason("");
    setRestoreReason("");
    setRenumberFormError(null);
    setArchiveError(null);
    setRestoreError(null);
    setReviewRestoreError(null);
    setLoadError(null);
    setBusy(null);
    setCurrentNumber(reportNumber ?? "");

    if (archived) return;
    setSuggestionLoading(true);
    void suggestReportNumber({ _id: reportId, source })
      .then((result) => {
        if (cancelled) return;
        setSuggestion(result);
        setCurrentNumber(result.current || reportNumber || "");
        setNextNumber(result.proposal || "");
      })
      .catch((cause) => {
        if (!cancelled) setLoadError(getPatrolErrorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setSuggestionLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [archived, isOpen, reportId, reportNumber, source]);

  const close = useCallback(() => {
    if (busy) return;
    onClose();
  }, [busy, onClose]);

  const submitRenumber = async () => {
    if (busy) return;
    const validation = renumberError({
      current: currentNumber,
      next: nextNumber,
      reason: renumberReason,
      taken: [],
    });
    if (validation) {
      setRenumberFormError(validation);
      return;
    }
    setBusy("renumber");
    setRenumberFormError(null);
    try {
      await renumberReport({
        _id: reportId,
        source,
        number: toAsciiDigits(nextNumber.trim()),
        reason: renumberReason.trim(),
      });
      toast.success("شماره استثنایی ثبت شد.");
      await onChanged();
      onClose();
    } catch (cause) {
      setRenumberFormError(getPatrolErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  };

  const submitArchive = async () => {
    if (busy) return;
    const validation = archiveReasonError(archiveReason);
    if (validation) {
      setArchiveError(validation);
      return;
    }
    setBusy("archive");
    setArchiveError(null);
    try {
      await archiveReport({
        _id: reportId,
        source,
        reason: archiveReason.trim(),
      });
      toast.success("گزارش بایگانی شد.");
      await onChanged();
      onClose();
    } catch (cause) {
      setArchiveError(getPatrolErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  };

  const submitRestore = async () => {
    if (busy) return;
    const validation = archiveReasonError(restoreReason);
    if (validation) {
      setRestoreError(validation);
      return;
    }
    setBusy("restore");
    setRestoreError(null);
    try {
      await restoreReport({
        _id: reportId,
        source,
        reason: restoreReason.trim(),
      });
      toast.success("گزارش بازیابی شد.");
      await onChanged();
      onClose();
    } catch (cause) {
      setRestoreError(getPatrolErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  };

  const submitReviewRestore = async () => {
    if (busy) return;
    setBusy("reviewRestore");
    setReviewRestoreError(null);
    try {
      const request = {
        set: { reportId, action: "restore" },
        get: reviewProjection as never,
      } as never;
      const response = source === "incident_report"
        ? await reviewIncidentReport(request)
        : await reviewReport(request);
      unwrapApiResponse(response);
      toast.success("گزارش ردشده به بررسی بازگردانده شد.");
      await onChanged();
      onClose();
    } catch (cause) {
      setReviewRestoreError(getPatrolErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  };

  const statusMeta =
    reviewStatus && reviewStatus in reviewStatusMeta
      ? reviewStatusMeta[reviewStatus as ReviewStatus]
      : null;

  return (
    <DarkModal
      isOpen={isOpen}
      title="مدیریت پرونده"
      onClose={close}
      footer={
        <Button variant="neutral" disabled={Boolean(busy)} onClick={close}>
          بستن
        </Button>
      }
    >
      <div className="max-h-[70vh] space-y-3 overflow-y-auto pl-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-fg" dir="ltr">
            {currentNumber || reportNumber || "—"}
          </span>
          {statusMeta && (
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] ${statusMeta.className}`}
            >
              {statusMeta.label}
            </span>
          )}
        </div>

        {loadError && <Notice tone="rose">{loadError}</Notice>}

        {archived ? (
          <div className="space-y-2 rounded-xl border border-line bg-surface-sunken p-3">
            <Notice tone="amber">
              این گزارش بایگانی‌شده است
              {archiveInfo?.reason ? ` — دلیل: ${archiveInfo.reason}` : ""}
              {archiveInfo?.by ? ` · ثبت‌کننده: ${archiveInfo.by}` : ""}
              {archiveInfo?.at ? ` · ${formatAuditTime(archiveInfo.at)}` : ""}
            </Notice>
            <AdminField label="دلیل بازیابی">
              <textarea
                rows={3}
                value={restoreReason}
                placeholder={ADMIN_MESSAGES.reasonRequired}
                onChange={(event) => {
                  setRestoreReason(event.target.value);
                  setRestoreError(null);
                }}
                className={ADMIN_INPUT_CLASS}
              />
            </AdminField>
            {restoreError && <Notice tone="rose">{restoreError}</Notice>}
            <div className="flex justify-end">
              <Button
                size="sm"
                loading={busy === "restore"}
                disabled={Boolean(busy) && busy !== "restore"}
                onClick={() => void submitRestore()}
              >
                بازیابی گزارش
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-2 rounded-xl border border-line bg-surface-sunken p-3">
              <h4 className="text-xs font-semibold text-fg">اصلاح شماره</h4>
              {suggestionLoading ? (
                <p className="text-[11px] text-fg-faint">
                  در حال دریافت شماره پیشنهادی…
                </p>
              ) : suggestion ? (
                <p className="text-[11px] text-fg-faint">
                  شماره پیشنهادی:{" "}
                  <span dir="ltr">{suggestion.proposal}</span>
                </p>
              ) : null}
              <AdminField label="شماره جدید">
                <input
                  type="text"
                  dir="ltr"
                  value={nextNumber}
                  onChange={(event) => {
                    setNextNumber(event.target.value);
                    setRenumberFormError(null);
                  }}
                  className={ADMIN_INPUT_CLASS}
                />
              </AdminField>
              <AdminField label="دلیل تغییر شماره">
                <textarea
                  rows={2}
                  value={renumberReason}
                  onChange={(event) => {
                    setRenumberReason(event.target.value);
                    setRenumberFormError(null);
                  }}
                  className={ADMIN_INPUT_CLASS}
                />
              </AdminField>
              {renumberFormError && (
                <Notice tone="rose">{renumberFormError}</Notice>
              )}
              <div className="flex justify-end">
                <Button
                  variant="warning"
                  size="sm"
                  loading={busy === "renumber"}
                  disabled={Boolean(busy) && busy !== "renumber"}
                  onClick={() => void submitRenumber()}
                >
                  ثبت تغییر شماره
                </Button>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-line bg-surface-sunken p-3">
              <h4 className="text-xs font-semibold text-fg">بایگانی گزارش</h4>
              <p className="text-[11px] leading-6 text-fg-faint">
                گزارش از صف بررسی، تحلیل‌ها و نقشه خارج می‌شود و سند و مستندات
                آن حفظ می‌ماند.
              </p>
              <AdminField label="دلیل بایگانی">
                <textarea
                  rows={2}
                  value={archiveReason}
                  placeholder={ADMIN_MESSAGES.reasonRequired}
                  onChange={(event) => {
                    setArchiveReason(event.target.value);
                    setArchiveError(null);
                  }}
                  className={ADMIN_INPUT_CLASS}
                />
              </AdminField>
              {archiveError && <Notice tone="rose">{archiveError}</Notice>}
              <div className="flex justify-end">
                <Button
                  variant="danger"
                  size="sm"
                  loading={busy === "archive"}
                  disabled={Boolean(busy) && busy !== "archive"}
                  onClick={() => void submitArchive()}
                >
                  بایگانی گزارش
                </Button>
              </div>
            </div>
          </>
        )}

        {reviewStatus === "rejected" && (
          <div className="space-y-2 rounded-xl border border-line bg-surface-sunken p-3">
            <h4 className="text-xs font-semibold text-fg">بازگردانی پرونده ردشده</h4>
            <p className="text-[11px] leading-6 text-fg-faint">
              گزارش ردشده به وضعیت «در حال بررسی» بازمی‌گردد و دلیل رد پاک می‌شود.
            </p>
            {reviewRestoreError && (
              <Notice tone="rose">{reviewRestoreError}</Notice>
            )}
            <div className="flex justify-end">
              <Button
                size="sm"
                loading={busy === "reviewRestore"}
                disabled={Boolean(busy) && busy !== "reviewRestore"}
                onClick={() => void submitReviewRestore()}
              >
                بازگردانی به بررسی
              </Button>
            </div>
          </div>
        )}

        <Link
          href={patrolManagerRoutes.adminHistory({ reportId, source })}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-sunken px-3 py-2 text-xs font-semibold text-fg transition-colors hover:bg-surface-hover"
        >
          تاریخچه تغییرات پرونده
        </Link>
      </div>
    </DarkModal>
  );
}
