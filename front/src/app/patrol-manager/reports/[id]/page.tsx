"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { reviewReport } from "@/app/actions/accident/reviewReport";
import { fetchAdminCaseState } from "@/app/actions/incident_report/admin";
import { fetchReportDetail } from "@/app/actions/incident_report/getReportDetail";
import { reviewIncidentReport } from "@/app/actions/incident_report/reviewReport";
import {
  getPatrolErrorMessage,
  unwrapApiResponse,
} from "@/utils/api-response";
import type { ReportDetailDoc } from "@/types/report-detail";
import { useAuth } from "@/context/AuthContext";
import { RoleNotice } from "@/components/system/RoleNotice";
import { ReviewCaseEditor } from "@/components/patrol/editor/ReviewCaseEditor";
import { PageSkeleton, RetryErrorBox } from "@/components/patrol/ui";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import { parseReportSource } from "@/utils/report-routes";
import { shouldAutoStartReview } from "@/utils/review-case";
import type { AdminCaseState } from "@/utils/review-admin";
import { reviewProjection } from "@/services/patrol-projections";

export default function ManagerReportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { userLevel } = useAuth();
  // The backend review policy accepts org leaders too (`isManagerViewer` or
  // `isOrgLeaderLevel` in `reviewTransition.ts`), and an OrgHead reaches this
  // console through the patrol-manager panel gate, so the page must not narrow
  // the audience back to Manager/Ghost.
  const isAdmin = userLevel === "Manager" || userLevel === "Ghost";
  const allowed =
    isAdmin || userLevel === "OrgHead" || userLevel === "UnitHead";
  const source = parseReportSource(searchParams?.get("source"));
  const autoStartedRef = useRef<string | null>(null);
  const [report, setReport] = useState<ReportDetailDoc | null>(null);
  const [archiveState, setArchiveState] = useState<AdminCaseState>({
    archived: false,
    archive: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const reportId = String(id);
    setLoading(true);
    setError(null);
    try {
      const doc = await fetchReportDetail(reportId, source);
      let state: AdminCaseState = { archived: false, archive: null };
      try {
        state = await fetchAdminCaseState({ _id: reportId, source });
      } catch {
        // A failed state lookup must not hide a readable case; the mutation
        // guards still refuse edits on an archived report.
      }
      setArchiveState(state);
      const autoStartKey = `${reportId}:${source}`;

      if (
        allowed &&
        !state.archived &&
        shouldAutoStartReview(doc) &&
        autoStartedRef.current !== autoStartKey
      ) {
        autoStartedRef.current = autoStartKey;
        try {
          const set = { reportId: doc._id, action: "start_review" as const };
          const response =
            source === "incident_report"
              ? await reviewIncidentReport({
                  set,
                  get: reviewProjection as never,
                })
              : await reviewReport({
                  set,
                  get: reviewProjection as never,
                });
          unwrapApiResponse(response);
          const refreshed = await fetchReportDetail(reportId, source);
          setReport(refreshed);
          return;
        } catch {
          // A refused auto-start must leave the case readable.
        }
      }

      setReport(doc);
    } catch (cause) {
      setError(getPatrolErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [allowed, id, source]);

  useEffect(() => {
    if (allowed) void load();
    else setLoading(false);
  }, [allowed, load]);

  if (!allowed) {
    return (
      <RoleNotice
        message={
          userLevel
            ? "شما به این گزارش دسترسی ندارید."
            : "برای مشاهده گزارش وارد حساب کاربری شوید."
        }
      />
    );
  }
  if (loading) return <PageSkeleton blocks={[72, 220, 320]} />;
  if (error || !report) {
    return (
      <RetryErrorBox
        message={error || "گزارش یافت نشد."}
        onRetry={() => void load()}
      />
    );
  }

  const archived = Boolean(archiveState.archived);

  return (
    <div>
      <div className="mb-3">
        <Link
          href={
            archived
              ? isAdmin
                ? patrolManagerRoutes.admin("archive")
                : patrolManagerRoutes.archive()
              : patrolManagerRoutes.queue()
          }
          className="text-xs text-brand-fg hover:underline"
        >
          {archived
            ? isAdmin
              ? "→ بازگشت به بایگانی مدیریت"
              : "→ بازگشت به بایگانی"
            : "→ بازگشت به صف بررسی"}
        </Link>
      </div>
      <ReviewCaseEditor
        key={`${report._id}:${report.updatedAt ?? ""}:${source}`}
        report={report}
        source={source}
        organizationId={report.organization?._id}
        archived={archived}
        archiveInfo={archiveState.archive}
        onRefresh={load}
      />
    </div>
  );
}
