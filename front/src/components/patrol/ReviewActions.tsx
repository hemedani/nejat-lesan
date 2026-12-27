"use client";

import { useEffect, useState } from "react";
import { reviewReport } from "@/app/actions/accident/reviewReport";
import { reviewIncidentReport } from "@/app/actions/incident_report/reviewReport";
import { getPatrolErrorMessage, unwrapApiResponse } from "@/utils/api-response";
import { availableReviewActions, reviewActionLabels } from "@/utils/patrol-status";
import type {
  ReviewAction,
  ReviewRejectCode,
  ReviewStatus,
} from "@/types/patrol";
import type { ReportSource } from "@/types/report-detail";
import MyInput from "@/components/atoms/MyInput";
import { Button } from "@/components/atoms/Button";
import { Notice } from "@/components/patrol/ui";
import { useScrollLock } from "@/hooks/useScrollLock";
import {
  decisionBlockedByDirty,
  normalizeNumberText,
} from "@/utils/review-edit";

const REJECT_CODES: Array<{ value: ReviewRejectCode; label: string }> = [
  { value: "duplicate", label: "گزارش تکراری" },
  { value: "invalid", label: "گزارش نامعتبر" },
  { value: "out_of_scope", label: "خارج از محدوده مسئولیت" },
  { value: "other", label: "سایر" },
];

const reviewProjection = {
  _id: 1,
  report_id: 1,
  review_status: 1,
  review_reason: 1,
  review_reject_reason: 1,
  review_duplicate_report_id: 1,
  reviewed_at: 1,
  completed_at: 1,
  reviewer: { _id: 1, first_name: 1, last_name: 1, personnel_code: 1 },
} as const;

/**
 * Apply one transition to one report, on whichever collection it lives.
 *
 * Both acts run the **same shared state machine** server-side
 * (`incident_report/oversight/reviewTransition.ts`) and differ only in which
 * collection the id is resolved against. Dispatching on `source` is therefore not
 * a nicety: this component used to hardcode `accident.reviewReport`, so approving
 * a row whose `source` was `incident_report` sent an id that is not in
 * `accident`. The act throws in that case, so the failure was loud — but a
 * reviewer could not complete a non-accident review from the detail page at all,
 * while the console's *bulk* bar could, because `bulkReviewReports` resolves the
 * model per row.
 *
 * `source` is required rather than defaulted to `accident`. A default would
 * reintroduce exactly that bug, quietly, for whoever adds the next caller.
 */
export function ReviewActions({
  report,
  source,
  onComplete,
  dirty = false,
  onSaveFirst,
}: {
  /**
   * Only what this component reads.
   *
   * Structural and minimal rather than `PatrolReport` or `ReportDetailDoc`: the
   * actions need an id and a review status, and naming a whole report shape here
   * would make every future change to that shape a compile error in this file.
   */
  report: {
    _id: string;
    review_status?: ReviewStatus;
    sketch_series?: string;
    sketch_serial?: string;
  };
  source: ReportSource;
  onComplete: () => Promise<void> | void;
  dirty?: boolean;
  onSaveFirst?: () => Promise<boolean>;
}) {
  const [pending, setPending] = useState<ReviewAction | null>(null);
  const [returnOpen, setReturnOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [rejectCode, setRejectCode] = useState<ReviewRejectCode>("duplicate");
  const [rejectNote, setRejectNote] = useState("");
  const [duplicateReportId, setDuplicateReportId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const actions = availableReviewActions(report.review_status);
  const modalOpen = returnOpen || rejectOpen;

  useScrollLock(modalOpen);

  useEffect(() => {
    if (!modalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setReturnOpen(false);
      setRejectOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [modalOpen]);

  const run = async (
    action: ReviewAction,
    actionReason?: string,
    extra?: { rejectCode?: ReviewRejectCode; duplicateReportId?: string },
  ) => {
    if (dirty && action === "return" && onSaveFirst) {
      const saved = await onSaveFirst();
      if (!saved) return;
    }
    setError(null);
    setPending(action);
    try {
      const set = {
        reportId: report._id,
        action,
        ...(actionReason ? { reason: actionReason } : {}),
        ...(extra?.rejectCode ? { rejectCode: extra.rejectCode } : {}),
        ...(extra?.duplicateReportId
          ? { duplicateReportId: extra.duplicateReportId }
          : {}),
      };
      const response =
        source === "incident_report"
          ? await reviewIncidentReport({ set, get: reviewProjection as never })
          : await reviewReport({ set, get: reviewProjection as never });
      unwrapApiResponse(response);
      setReturnOpen(false);
      setRejectOpen(false);
      setReason("");
      setRejectNote("");
      setDuplicateReportId("");
      await onComplete();
    } catch (cause) {
      setError(getPatrolErrorMessage(cause));
      if (actionReason) setReturnOpen(false);
    } finally {
      setPending(null);
    }
  };

  const rejectError =
    rejectCode === "other" && !rejectNote.trim()
      ? "برای رد با دلیل «سایر»، ثبت توضیح الزامی است."
      : rejectCode === "duplicate" && !duplicateReportId.trim()
      ? "شماره پرونده مرجع را وارد کنید."
      : undefined;

  if (!actions.length) {
    return (
      <p className="text-sm text-fg-faint">اقدام مدیریتی برای این وضعیت موجود نیست.</p>
    );
  }

  const decisionBlocked = actions.some((action) =>
    decisionBlockedByDirty(action, dirty)
  );
  const sketchComplete = ["sketch_series", "sketch_serial"].every((key) => {
    const raw = (report as Record<string, unknown>)[key];
    if (raw === null || raw === undefined) return false;
    const value = normalizeNumberText(String(raw)).trim();
    return /^\d{1,30}$/.test(value);
  });
  const sketchRequired =
    source === "accident" && report.review_status === "approved" &&
    !sketchComplete;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => {
          const blocked = decisionBlockedByDirty(action, !!dirty);
          if (action === "return") {
            return (
              <Button
                key={action}
                variant="warning"
                disabled={!!pending}
                onClick={() => setReturnOpen(true)}
              >
                {reviewActionLabels[action]}
              </Button>
            );
          }
          if (action === "reject") {
            return (
              <Button
                key={action}
                variant="danger"
                disabled={!!pending || blocked}
                onClick={() => setRejectOpen(true)}
              >
                {reviewActionLabels[action]}
              </Button>
            );
          }
          const completeBlocked = action === "complete" && sketchRequired;
          return (
            <Button
              key={action}
              disabled={!!pending || blocked || completeBlocked}
              loading={pending === action}
              onClick={() => void run(action)}
            >
              {pending === action ? "در حال ثبت..." : reviewActionLabels[action]}
            </Button>
          );
        })}
      </div>

      {sketchRequired && (
        <Notice tone="amber">
          برای تکمیل گزارش، شماره سری و سریال کروکی را در بخش دفتر وارد کنید.
        </Notice>
      )}

      {dirty && decisionBlocked && (
        <Notice tone="amber">
          برای تأیید یا تکمیل، ابتدا تغییرات را ذخیره کنید.
        </Notice>
      )}

      {rejectOpen && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <h3 className="mb-4 text-lg font-bold text-fg">رد گزارش</h3>
            <label className="mb-3 block">
              <span className="mb-1 block text-sm font-medium text-fg-muted">
                دلیل رد
              </span>
              <select
                className="w-full rounded-lg border border-line bg-surface-sunken p-2 text-sm"
                value={rejectCode}
                onChange={(event) =>
                  setRejectCode(event.target.value as ReviewRejectCode)}
              >
                {REJECT_CODES.map((code) => (
                  <option key={code.value} value={code.value}>
                    {code.label}
                  </option>
                ))}
              </select>
            </label>
            {rejectCode === "duplicate" && (
              <MyInput
                name="reject-duplicate-report-id"
                label="شماره پرونده مرجع"
                placeholder="مثلاً REP-2026-1234"
                value={duplicateReportId}
                onValueChange={setDuplicateReportId}
                errMsg={rejectError}
              />
            )}
            <MyInput
              type="textarea"
              name="reject-note"
              label={
                rejectCode === "other"
                  ? "توضیح (الزامی)"
                  : "توضیح (اختیاری)"
              }
              placeholder="دلیل رد را برای مأمور گشت شرح دهید..."
              rows={3}
              value={rejectNote}
              onValueChange={setRejectNote}
              errMsg={
                rejectCode === "duplicate" ? undefined : rejectError
              }
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="neutral" onClick={() => setRejectOpen(false)}>
                انصراف
              </Button>
              <Button
                variant="danger"
                disabled={!!pending || !!rejectError}
                loading={pending === "reject"}
                onClick={() =>
                  void run(
                    "reject",
                    rejectNote.trim() || undefined,
                    {
                      rejectCode,
                      duplicateReportId:
                        rejectCode === "duplicate"
                          ? duplicateReportId.trim()
                          : undefined,
                    },
                  )}
              >
                ثبت رد گزارش
              </Button>
            </div>
          </div>
        </div>
      )}

      {returnOpen && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <h3 className="mb-4 text-lg font-bold text-fg">برگشت گزارش برای اصلاح</h3>
            <MyInput
              type="textarea"
              name="return-reason"
              label="دلیل برگشت برای اصلاح"
              placeholder="دلیل اصلاح را برای مأمور گشت شرح دهید..."
              rows={3}
              value={reason}
              onValueChange={setReason}
              errMsg={!reason.trim() ? "ثبت دلیل الزامی است." : undefined}
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="neutral" onClick={() => setReturnOpen(false)}>
                انصراف
              </Button>
              <Button
                variant="warning"
                disabled={!reason.trim() || !!pending}
                loading={pending === "return"}
                onClick={() => void run("return", reason.trim())}
              >
                ثبت برگشت
              </Button>
            </div>
          </div>
        </div>
      )}

      {error && <Notice tone="rose">{error}</Notice>}
    </div>
  );
}
