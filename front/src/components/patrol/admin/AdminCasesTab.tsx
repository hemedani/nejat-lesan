"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import toast from "react-hot-toast";
import { reviewReport } from "@/app/actions/accident/reviewReport";
import { reviewIncidentReport } from "@/app/actions/incident_report/reviewReport";
import { fetchOversightList } from "@/app/actions/incident_report/getOversightList";
import { reviewProjection } from "@/services/patrol-projections";
import {
  EmptyState,
  PageSkeleton,
  RetryErrorBox,
} from "@/components/patrol/ui";
import { getPatrolErrorMessage, unwrapApiResponse } from "@/utils/api-response";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import { reportDetailHref } from "@/utils/report-routes";
import {
  normalizeReviewStatus,
  reviewStatusMeta,
} from "@/utils/patrol-status";
import type { OversightRow } from "@/services/report-sources";
import {
  ADMIN_CARD_CLASS,
  ADMIN_TABLE_CLASS,
  ADMIN_TD_CLASS,
  ADMIN_TH_CLASS,
} from "./shared";

const CASE_LINK_CLASS =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-brand-border bg-brand-soft px-3 py-2 text-xs font-semibold text-brand-fg transition-colors hover:bg-surface-hover";

const reportTypeLabel = (row: OversightRow): string =>
  row.group_title ||
  row.type?.name ||
  (row.source === "accident" ? "تصادف" : "رخداد");

/** FR-019/FR-020 active-cases tab: entry point to each case's admin modal. */
export function AdminCasesTab() {
  const [rows, setRows] = useState<OversightRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [restoringKey, setRestoringKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchOversightList({
        page: 1,
        limit: 100,
        sort: "newest",
      });
      setRows(result.rows);
    } catch (cause) {
      setError(getPatrolErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const restoreRejected = async (row: OversightRow) => {
    const key = `${row.source}:${row._id}`;
    setRestoringKey(key);
    setError(null);
    try {
      const request = {
        set: { reportId: row._id, action: "restore" },
        get: reviewProjection as never,
      } as never;
      const response = row.source === "incident_report"
        ? await reviewIncidentReport(request)
        : await reviewReport(request);
      unwrapApiResponse(response);
      toast.success("گزارش ردشده به بررسی بازگردانده شد.");
      await load();
    } catch (cause) {
      setError(getPatrolErrorMessage(cause));
    } finally {
      setRestoringKey(null);
    }
  };

  if (loading) return <PageSkeleton blocks={[96, 280]} />;
  if (error) return <RetryErrorBox message={error} onRetry={() => void load()} />;

  return (
    <div className="space-y-3">
      <section className={ADMIN_CARD_CLASS}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-fg">پرونده‌های فعال</h2>
          <span className="text-xs text-fg-faint">
            {rows.length.toLocaleString("fa-IR")} پرونده
          </span>
        </div>

        {rows.length ? (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className={ADMIN_TABLE_CLASS}>
              <thead className="bg-surface-sunken text-fg-muted">
                <tr>
                  <th className={ADMIN_TH_CLASS}>شماره گزارش</th>
                  <th className={ADMIN_TH_CLASS}>نوع گزارش</th>
                  <th className={ADMIN_TH_CLASS}>وضعیت بررسی</th>
                  <th className={ADMIN_TH_CLASS}>عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => {
                  const status = normalizeReviewStatus(row.review_status);
                  const meta = reviewStatusMeta[status];
                  return (
                    <tr key={`${row.source}:${row._id}`}>
                      <td className={ADMIN_TD_CLASS} dir="ltr">
                        {row.report_id ||
                          `#${row.serial ?? row._id.slice(-6)}`}
                      </td>
                      <td className={`${ADMIN_TD_CLASS} text-fg-muted`}>
                        {reportTypeLabel(row)}
                      </td>
                      <td className={ADMIN_TD_CLASS}>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] ${meta.className}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className={ADMIN_TD_CLASS}>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={reportDetailHref(
                              patrolManagerRoutes.root(),
                              row._id,
                              row.source,
                            )}
                            className={CASE_LINK_CLASS}
                          >
                            مدیریت پرونده
                          </Link>
                          {row.review_status === "rejected" && (
                            <button
                              type="button"
                              disabled={restoringKey === `${row.source}:${row._id}`}
                              onClick={() => void restoreRejected(row)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-tint-border bg-tint-soft px-3 py-2 text-xs font-semibold text-tint-fg transition-colors hover:bg-surface-hover disabled:opacity-50"
                            >
                              {restoringKey === `${row.source}:${row._id}`
                                ? "در حال بازگردانی..."
                                : "بازگردانی"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState message="پرونده فعالی وجود ندارد." />
        )}
      </section>
    </div>
  );
}
