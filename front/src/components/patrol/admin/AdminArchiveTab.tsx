"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";

import {
  fetchAdminArchive,
  restoreReport,
} from "@/app/actions/incident_report/admin";
import { Button } from "@/components/atoms/Button";
import { DarkModal } from "@/components/patrol/DarkModal";
import {
  EmptyState,
  Notice,
  PageSkeleton,
  RetryErrorBox,
} from "@/components/patrol/ui";
import { getPatrolErrorMessage } from "@/utils/api-response";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import { reportDetailHref } from "@/utils/report-routes";
import {
  ADMIN_MESSAGES,
  archiveReasonError,
  formatAuditTime,
  type AdminArchiveRow,
} from "@/utils/review-admin";
import {
  ADMIN_CARD_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_TABLE_CLASS,
  ADMIN_TD_CLASS,
  ADMIN_TH_CLASS,
  AdminField,
} from "./shared";

const VIEW_LINK_CLASS =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-sunken px-3 py-2 text-xs font-semibold text-fg transition-colors hover:bg-surface-hover";

/** FR-019 admin archive tab: archived reports with their restore dialog. */
export function AdminArchiveTab() {
  const [rows, setRows] = useState<AdminArchiveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState<AdminArchiveRow | null>(null);
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchAdminArchive());
    } catch (cause) {
      setError(getPatrolErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openRestore = (row: AdminArchiveRow) => {
    setRestoring(row);
    setReason("");
    setFormError(null);
  };

  const closeModal = () => {
    if (saving) return;
    setRestoring(null);
    setReason("");
    setFormError(null);
  };

  const submitRestore = async () => {
    if (!restoring || saving) return;
    const validation = archiveReasonError(reason);
    if (validation) {
      setFormError(validation);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await restoreReport({
        _id: restoring._id,
        source: restoring.source,
        reason: reason.trim(),
      });
      toast.success("گزارش بازیابی شد.");
      setRestoring(null);
      setReason("");
      await load();
    } catch (cause) {
      setFormError(getPatrolErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PageSkeleton blocks={[96, 260]} />;
  if (error) return <RetryErrorBox message={error} onRetry={() => void load()} />;

  return (
    <div className="space-y-3">
      <section className={ADMIN_CARD_CLASS}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-fg">
            گزارش‌های بایگانی‌شده
          </h2>
          <span className="text-xs text-fg-faint">
            {rows.length.toLocaleString("fa-IR")} گزارش
          </span>
        </div>

        {rows.length ? (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className={ADMIN_TABLE_CLASS}>
              <thead className="bg-surface-sunken text-fg-muted">
                <tr>
                  <th className={ADMIN_TH_CLASS}>شماره گزارش</th>
                  <th className={ADMIN_TH_CLASS}>علت بایگانی</th>
                  <th className={ADMIN_TH_CLASS}>ثبت‌کننده</th>
                  <th className={ADMIN_TH_CLASS}>زمان</th>
                  <th className={ADMIN_TH_CLASS}>عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => (
                  <tr key={`${row.source}:${row._id}`}>
                    <td className={ADMIN_TD_CLASS} dir="ltr">
                      {row.report_id ||
                        `#${row.serial ?? row._id.slice(-6)}`}
                    </td>
                    <td className={`${ADMIN_TD_CLASS} break-words`}>
                      {row.reason || "—"}
                    </td>
                    <td className={`${ADMIN_TD_CLASS} text-fg-muted`}>
                      {row.by || "—"}
                    </td>
                    <td
                      className={`${ADMIN_TD_CLASS} whitespace-nowrap text-fg-muted`}
                    >
                      {row.at ? formatAuditTime(row.at) : "—"}
                    </td>
                    <td className={ADMIN_TD_CLASS}>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={reportDetailHref(
                            patrolManagerRoutes.root(),
                            row._id,
                            row.source,
                          )}
                          className={VIEW_LINK_CLASS}
                        >
                          مشاهده
                        </Link>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openRestore(row)}
                        >
                          بازیابی
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState message="گزارش بایگانی‌شده وجود ندارد." />
        )}
      </section>

      <DarkModal
        isOpen={Boolean(restoring)}
        title="بازیابی گزارش"
        onClose={closeModal}
        footer={
          <>
            <Button variant="neutral" disabled={saving} onClick={closeModal}>
              انصراف
            </Button>
            <Button loading={saving} onClick={() => void submitRestore()}>
              بازیابی گزارش
            </Button>
          </>
        }
      >
        {restoring && (
          <div className="space-y-3">
            <p className="text-sm text-fg-muted">
              پرونده{" "}
              <span className="font-semibold text-fg" dir="ltr">
                {restoring.report_id ||
                  `#${restoring.serial ?? restoring._id.slice(-6)}`}
              </span>{" "}
              به محدوده عادی گزارش‌ها بازمی‌گردد.
            </p>
            <AdminField label="دلیل بازیابی">
              <textarea
                rows={3}
                value={reason}
                placeholder={ADMIN_MESSAGES.reasonRequired}
                onChange={(event) => {
                  setReason(event.target.value);
                  setFormError(null);
                }}
                className={ADMIN_INPUT_CLASS}
              />
            </AdminField>
            {formError && <Notice tone="rose">{formError}</Notice>}
          </div>
        )}
      </DarkModal>
    </div>
  );
}
