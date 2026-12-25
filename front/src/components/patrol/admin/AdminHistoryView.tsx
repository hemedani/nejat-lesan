"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";

import {
  annotateAdminAudit,
  fetchAdminAudit,
} from "@/app/actions/incident_report/admin";
import { Button } from "@/components/atoms/Button";
import { DarkModal } from "@/components/patrol/DarkModal";
import {
  EmptyState,
  Notice,
  PageSkeleton,
  RetryErrorBox,
} from "@/components/patrol/ui";
import { RoleNotice } from "@/components/system/RoleNotice";
import { useAuth } from "@/context/AuthContext";
import { getPatrolErrorMessage } from "@/utils/api-response";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import { reportDetailHref } from "@/utils/report-routes";
import {
  ADMIN_AUDIT_ALL,
  ADMIN_AUDIT_CSV_FILENAME,
  ADMIN_MESSAGES,
  adminAuditActions,
  adminAuditCsvText,
  adminAuditUsers,
  auditDateWarning,
  formatAuditTime,
  isAdminLevel,
  matchingAdminAudit,
  paginateAdminAudit,
  toPersianDigits,
  type AdminAuditEvent,
  type AdminAuditFilters,
} from "@/utils/review-admin";
import {
  ADMIN_CARD_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_LABEL_CLASS,
  AdminField,
} from "./shared";

const ANNOTATION_ACTION = "یادداشت ممیزی";

const EMPTY_FILTERS: AdminAuditFilters = {
  query: "",
  action: ADMIN_AUDIT_ALL,
  user: ADMIN_AUDIT_ALL,
  dateFrom: "",
  dateTo: "",
};

const downloadCsv = (text: string, filename: string) => {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
};

/**
 * FR-020 audit history view (global or scoped to one case).
 *
 * Filtering, date validation, pagination (12 rows) and CSV generation are pure
 * helpers in `utils/review-admin.ts`; this component only owns the query and
 * the annotation dialog.
 */
export function AdminHistoryView() {
  const { userLevel } = useAuth();
  const searchParams = useSearchParams();
  const reportId = searchParams?.get("reportId")?.trim() || undefined;
  const sourceRaw = searchParams?.get("source");
  const source = sourceRaw === "accident" || sourceRaw === "incident_report"
    ? sourceRaw
    : undefined;

  const [events, setEvents] = useState<AdminAuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<AdminAuditFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [annotating, setAnnotating] = useState<AdminAuditEvent | null>(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);

  const allowed = isAdminLevel(userLevel);

  const load = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    setError(null);
    try {
      const scoped = reportId
        ? { reportId, ...(source ? { source } : {}) }
        : {};
      setEvents(await fetchAdminAudit(scoped));
    } catch (cause) {
      setError(getPatrolErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [allowed, reportId, source]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [filters]);

  const actions = useMemo(() => adminAuditActions(events), [events]);
  const users = useMemo(() => adminAuditUsers(events), [events]);
  const filtered = useMemo(
    () => matchingAdminAudit(events, filters),
    [events, filters],
  );
  const warning = useMemo(
    () =>
      auditDateWarning({
        dateFrom: filters.dateFrom,
        dateTo: filters.dateTo,
      }),
    [filters.dateFrom, filters.dateTo],
  );
  const paged = useMemo(
    () => paginateAdminAudit(filtered, page),
    [filtered, page],
  );

  const updateFilter = (patch: Partial<AdminAuditFilters>) =>
    setFilters((current) => ({ ...current, ...patch }));

  const exportCsv = () => {
    if (!filtered.length) return;
    downloadCsv(adminAuditCsvText(filtered), ADMIN_AUDIT_CSV_FILENAME);
  };

  const openAnnotate = (event: AdminAuditEvent) => {
    setAnnotating(event);
    setNote(event.annotation ?? "");
    setNoteError(null);
  };

  const closeAnnotate = () => {
    if (savingNote) return;
    setAnnotating(null);
    setNote("");
    setNoteError(null);
  };

  const submitAnnotation = async () => {
    if (!annotating || savingNote) return;
    const text = note.trim();
    if (!text) {
      setNoteError(ADMIN_MESSAGES.noteRequired);
      return;
    }
    setSavingNote(true);
    setNoteError(null);
    try {
      const targetReportId = annotating.reportId ?? reportId;
      await annotateAdminAudit({
        eventId: annotating.id,
        note: text,
        ...(targetReportId ? { reportId: targetReportId } : {}),
        ...(source ? { source } : {}),
        targetAction: annotating.action,
      });
      toast.success("یادداشت ممیزی ثبت شد.");
      setAnnotating(null);
      setNote("");
      await load();
    } catch (cause) {
      setNoteError(getPatrolErrorMessage(cause));
    } finally {
      setSavingNote(false);
    }
  };

  if (!allowed) {
    return (
      <RoleNotice
        message={
          userLevel
            ? "دسترسی به مدیریت سامانه برای این نقش فعال نیست."
            : "برای مشاهده این بخش وارد حساب کاربری شوید."
        }
      />
    );
  }

  const reportNumber =
    events.find((event) => event.reportNumber)?.reportNumber ||
    (reportId ? `#${reportId.slice(-6)}` : "");
  const backCaseHref = reportId
    ? reportDetailHref(
      patrolManagerRoutes.root(),
      reportId,
      source ?? "incident_report",
    )
    : undefined;

  return (
    <div>
      <header className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-bold text-fg">
            {reportId ? "تاریخچه این پرونده" : "تاریخچه تغییرات"}
          </h1>
          <p className="mt-1 text-xs text-fg-faint">
            {reportId
              ? `سوابق گردش کار و تغییرات پرونده ${reportNumber}`
              : "سوابق گردش کار و تغییرات فیلدها"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {reportId && backCaseHref && (
            <Link
              href={backCaseHref}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-sunken px-3 py-2 text-xs font-semibold text-fg transition-colors hover:bg-surface-hover"
            >
              بازگشت به پرونده
            </Link>
          )}
          {reportId ? (
            <Link
              href={patrolManagerRoutes.adminHistory()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface-hover px-3 py-2 text-xs font-semibold text-fg transition-colors hover:bg-surface-hover"
            >
              مشاهده همه سوابق
            </Link>
          ) : (
            <Link
              href={patrolManagerRoutes.admin()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface-hover px-3 py-2 text-xs font-semibold text-fg transition-colors hover:bg-surface-hover"
            >
              بازگشت به مدیریت سامانه
            </Link>
          )}
        </div>
      </header>

      <section className={ADMIN_CARD_CLASS}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-fg">
            {reportId ? "تاریخچه این پرونده" : "رویدادهای ثبت‌شده"}
          </h2>
          <Button
            variant="secondary"
            size="sm"
            disabled={!filtered.length}
            onClick={exportCsv}
          >
            دریافت CSV
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <AdminField label="جست‌وجو">
            <input
              type="search"
              value={filters.query ?? ""}
              placeholder="گزارش، توضیح یا مقدار"
              onChange={(event) => updateFilter({ query: event.target.value })}
              className={ADMIN_INPUT_CLASS}
            />
          </AdminField>
          <AdminField label="نوع عملیات">
            <select
              value={filters.action ?? ADMIN_AUDIT_ALL}
              onChange={(event) => updateFilter({ action: event.target.value })}
              className={ADMIN_INPUT_CLASS}
            >
              <option value={ADMIN_AUDIT_ALL}>همه عملیات</option>
              {actions.map((action) => (
                <option key={action} value={action}>
                  {action}
                </option>
              ))}
            </select>
          </AdminField>
          <AdminField label="کاربر">
            <select
              value={filters.user ?? ADMIN_AUDIT_ALL}
              onChange={(event) => updateFilter({ user: event.target.value })}
              className={ADMIN_INPUT_CLASS}
            >
              <option value={ADMIN_AUDIT_ALL}>همه کاربران</option>
              {users.map((user) => (
                <option key={user} value={user}>
                  {user}
                </option>
              ))}
            </select>
          </AdminField>
          <AdminField label="از تاریخ">
            <input
              type="text"
              dir="ltr"
              value={filters.dateFrom ?? ""}
              placeholder="۱۴۰۵/۰۸/۲۸"
              onChange={(event) =>
                updateFilter({ dateFrom: event.target.value })
              }
              className={ADMIN_INPUT_CLASS}
            />
          </AdminField>
          <AdminField label="تا تاریخ">
            <input
              type="text"
              dir="ltr"
              value={filters.dateTo ?? ""}
              placeholder="۱۴۰۵/۰۸/۲۸"
              onChange={(event) => updateFilter({ dateTo: event.target.value })}
              className={ADMIN_INPUT_CLASS}
            />
          </AdminField>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            variant="neutral"
            size="sm"
            onClick={() => setFilters(EMPTY_FILTERS)}
          >
            پاک‌کردن فیلتر تاریخچه
          </Button>
          <span className={ADMIN_LABEL_CLASS}>
            {toPersianDigits(filtered.length)} رویداد
          </span>
        </div>

        {warning && (
          <div className="mt-3">
            <Notice tone="amber">{warning}</Notice>
          </div>
        )}
      </section>

      {loading ? (
        <div className="mt-4">
          <PageSkeleton blocks={[120, 120, 120]} />
        </div>
      ) : error ? (
        <div className="mt-4">
          <RetryErrorBox message={error} onRetry={() => void load()} />
        </div>
      ) : paged.rows.length ? (
        <>
          <div className="mt-4 space-y-3">
            {paged.rows.map((event) => (
              <article
                key={event.id}
                className="rounded-2xl border border-line bg-surface/75 p-4"
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-fg">
                    {event.action}
                  </h3>
                  {!reportId && (
                    <span className="rounded-full border border-line bg-surface-sunken px-2.5 py-0.5 text-[10px] text-fg-muted">
                      {event.settings
                        ? "تنظیمات سامانه"
                        : event.reportNumber || event.reportId || "—"}
                    </span>
                  )}
                </div>
                <p className="text-xs text-fg-muted">
                  {event.user || "—"} · {formatAuditTime(event.at)}
                </p>
                {event.note && (
                  <p className="mt-2 text-xs leading-6 text-fg">
                    {event.note}
                  </p>
                )}
                {(event.changes?.length ?? 0) > 0 && (
                  <details className="mt-2 rounded-xl border border-line bg-surface-sunken p-3">
                    <summary className="cursor-pointer text-xs text-fg-muted">
                      {toPersianDigits(event.changes?.length ?? 0)} تغییر ·
                      مقدار قبلی و جدید
                    </summary>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full text-right text-xs">
                        <thead className="text-fg-muted">
                          <tr>
                            <th className="px-2 py-1 font-medium">فیلد</th>
                            <th className="px-2 py-1 font-medium">قبلی</th>
                            <th className="px-2 py-1 font-medium">جدید</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {(event.changes ?? []).map((change, index) => (
                            <tr key={`${event.id}:${index}`}>
                              <td className="px-2 py-1 text-fg-muted">
                                {change.path || "—"}
                              </td>
                              <td className="break-words px-2 py-1 text-fg">
                                {change.before || "—"}
                              </td>
                              <td className="break-words px-2 py-1 text-fg">
                                {change.after || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}
                {event.annotation && (
                  <p className="tint-amber mt-2 rounded-xl border border-tint-border bg-tint-soft p-2.5 text-xs leading-6 text-tint-fg">
                    {event.annotation}
                  </p>
                )}
                {!event.action.startsWith(ANNOTATION_ACTION) && (
                  <div className="mt-2">
                    <Button
                      variant="neutral"
                      size="sm"
                      onClick={() => openAnnotate(event)}
                    >
                      یادداشت ممیزی
                    </Button>
                  </div>
                )}
              </article>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-fg-faint">
              {toPersianDigits(paged.total)} رویداد
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="neutral"
                size="sm"
                disabled={paged.page <= 1}
                onClick={() => setPage(paged.page - 1)}
              >
                صفحه قبل
              </Button>
              <span className="text-xs text-fg-muted">
                {toPersianDigits(paged.page)} /{" "}
                {toPersianDigits(paged.pageCount)}
              </span>
              <Button
                variant="neutral"
                size="sm"
                disabled={paged.page >= paged.pageCount}
                onClick={() => setPage(paged.page + 1)}
              >
                صفحه بعد
              </Button>
            </div>
          </div>
        </>
      ) : (
        <div className="mt-4">
          <EmptyState message="سابقه‌ای مطابق فیلترها پیدا نشد." />
        </div>
      )}

      <DarkModal
        isOpen={Boolean(annotating)}
        title="یادداشت ممیزی"
        onClose={closeAnnotate}
        footer={
          <>
            <Button variant="neutral" disabled={savingNote} onClick={closeAnnotate}>
              انصراف
            </Button>
            <Button loading={savingNote} onClick={() => void submitAnnotation()}>
              ذخیره یادداشت
            </Button>
          </>
        }
      >
        {annotating && (
          <div className="space-y-3">
            <p className="text-xs text-fg-muted">
              {annotating.action} · {formatAuditTime(annotating.at)}
            </p>
            <AdminField label="یادداشت">
              <textarea
                rows={4}
                value={note}
                onChange={(event) => {
                  setNote(event.target.value);
                  setNoteError(null);
                }}
                className={ADMIN_INPUT_CLASS}
              />
            </AdminField>
            {noteError && <Notice tone="rose">{noteError}</Notice>}
          </div>
        )}
      </DarkModal>
    </div>
  );
}
