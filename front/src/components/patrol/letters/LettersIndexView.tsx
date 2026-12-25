"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  fetchInsuranceEligibleSources,
  type InsuranceEligibleSource,
} from "@/app/actions/incident_report/getInsuranceSources";
import { Button } from "@/components/atoms/Button";
import { EmptyState, PageSkeleton, RetryErrorBox } from "@/components/patrol/ui";
import { getPatrolErrorMessage } from "@/utils/api-response";
import { formatJalaliDateTime } from "@/utils/formatters";
import { LETTER_CSS } from "@/utils/letter-style";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import { reviewStatusMeta } from "@/utils/patrol-status";
import { toPersianDigits } from "@/utils/review-letter";

const occurredLabel = (value?: string): string => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : formatJalaliDateTime(date);
};

/**
 * Internal multi-source insurance letter index.
 *
 * Not linked from the sidebar (spec chapter 17): the case page button is the
 * operational entry point, and this route exists for combining several
 * approved/completed reports into one letter. Eligibility is resolved on the
 * server per report because a list row carries no damage items.
 */
export function LettersIndexView() {
  const router = useRouter();
  const [sources, setSources] = useState<InsuranceEligibleSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [selectionError, setSelectionError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void fetchInsuranceEligibleSources()
      .then((result) => {
        if (cancelled) return;
        setSources(result.sources);
        setSelected((current) => {
          const available = new Set(result.sources.map((item) => item.id));
          const next = new Set<string>();
          current.forEach((id) => {
            if (available.has(id)) next.add(id);
          });
          return next;
        });
      })
      .catch((cause) => {
        if (!cancelled) setError(getPatrolErrorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const toggle = useCallback((id: string) => {
    setSelectionError("");
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const openLetter = () => {
    if (!selected.size) {
      setSelectionError("دست‌کم یک گزارش تأییدشده دارای خسارت انتخاب کنید.");
      return;
    }
    setSelectionError("");
    router.push(patrolManagerRoutes.insuranceLetter([...selected], "letters"));
  };

  return (
    <div className="insurance-page">
      <style>{LETTER_CSS}</style>
      <header className="insurance-head">
        <div>
          <h1>نامه‌های بیمه</h1>
          <p className="insurance-muted">
            گزارش‌های تأییدشده دارای خسارت تجهیزات راه را برای تهیه نامه انتخاب
            کنید.
          </p>
        </div>
      </header>

      {loading ? (
        <PageSkeleton blocks={[80, 240]} />
      ) : error ? (
        <RetryErrorBox
          message={error}
          onRetry={() => setReloadToken((token) => token + 1)}
        />
      ) : !sources.length ? (
        <EmptyState message="گزارش تأییدشده دارای خسارت در دسترس نیست." />
      ) : (
        <section className="insurance-panel">
          <div className="insurance-panel-head">
            <div>
              <h2>گزارش‌های مبدأ</h2>
            </div>
          </div>
          <div className="insurance-panel-body">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                openLetter();
              }}
            >
              <div className="overflow-x-auto">
                <table className="insurance-source-table">
                  <thead>
                    <tr>
                      <th scope="col">انتخاب گزارش</th>
                      <th scope="col">نوع گزارش</th>
                      <th scope="col">وضعیت</th>
                      <th scope="col">تاریخ وقوع</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sources.map((item) => {
                      const meta = reviewStatusMeta[
                        item.reviewStatus as keyof typeof reviewStatusMeta
                      ];
                      return (
                        <tr key={`${item.source}:${item.id}`}>
                          <td>
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                name="reports"
                                value={item.id}
                                checked={selected.has(item.id)}
                                onChange={() => toggle(item.id)}
                              />
                              <bdi dir="ltr">{item.reportNumber}</bdi>
                            </label>
                          </td>
                          <td>{item.type || "—"}</td>
                          <td>
                            {meta ? (
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[10px] ${meta.className}`}
                              >
                                {meta.label}
                              </span>
                            ) : (
                              item.reviewStatus || "—"
                            )}
                          </td>
                          <td>
                            <bdi dir="ltr">{occurredLabel(item.occurredAt)}</bdi>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button type="submit" variant="primary" size="md">
                  تهیه نامه بیمه
                </Button>
                <span className="text-xs text-fg-faint">
                  {toPersianDigits(sources.length)} گزارش قابل انتخاب
                </span>
              </div>
              {selectionError && (
                <p className="mt-2 text-xs text-danger-fg" role="alert">
                  {selectionError}
                </p>
              )}
            </form>
          </div>
        </section>
      )}
    </div>
  );
}
