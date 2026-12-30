"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";

import { fetchOversightAnalysis } from "@/app/actions/incident_report/getOversightAnalysis";
import { getPatrolOfficers } from "@/app/actions/user/getPatrolOfficers";
import { AnalysisCharts } from "@/components/patrol/analysis/AnalysisCharts";
import { AnalysisFilters } from "@/components/patrol/analysis/AnalysisFilters";
import { AnalysisMapView } from "@/components/patrol/analysis/AnalysisMapView";
import { AnalysisTable } from "@/components/patrol/analysis/AnalysisTable";
import {
  Notice,
  PageSkeleton,
  RetryErrorBox,
} from "@/components/patrol/ui";
import { usePanelScope } from "@/components/system/PanelScopeProvider";
import type {
  OversightAnalysisKey,
  OversightAnalysisModel,
  OversightAnalysisPeriodUnit,
} from "@/services/report-sources";
import {
  getPatrolErrorMessage,
  unwrapApiResponse,
} from "@/utils/api-response";
import { formatNumber } from "@/utils/formatters";
import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";
import {
  ANALYSIS_AXIS_LABELS,
  ANALYSIS_CHART_LABELS,
  ANALYSIS_COLLISIONS,
  ANALYSIS_DEFAULTS,
  ANALYSIS_DESCRIPTIONS,
  ANALYSIS_REFRESH_MESSAGE,
  ANALYSIS_TABS,
  analysisCsvFilename,
  analysisFilterChips,
  analysisMemory,
  axisForChart,
  buildAnalysisCsv,
  chartsForAxis,
  toAnalysisRequest,
  toPersianDigits,
  type AnalysisAxis,
  type AnalysisFilterValues,
} from "@/utils/review-analysis";

const SELECT_CLASS =
  "rounded-lg border border-line bg-surface-sunken px-3 py-2 text-sm text-fg outline-none focus:border-line-focus";

const toRows = (response: unknown): Array<Record<string, unknown>> => {
  const body = unwrapApiResponse<unknown>(response);
  if (Array.isArray(body)) return body as Array<Record<string, unknown>>;
  if (body && typeof body === "object") {
    const rows = (body as { rows?: unknown }).rows;
    if (Array.isArray(rows)) return rows as Array<Record<string, unknown>>;
  }
  return [];
};

const KPI_TONES = [
  { box: "bg-brand-soft", icon: "text-brand-fg" },
  { box: "bg-danger-soft", icon: "text-danger-fg" },
  { box: "bg-success-soft", icon: "text-success-fg" },
  { box: "tint-warning bg-tint-strong", icon: "text-tint-fg" },
] as const;

function KpiIcon({ label }: { label: string }) {
  if (label.includes("ساعت")) {
    return (
      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
        <path
          fillRule="evenodd"
          d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
          clipRule="evenodd"
        />
      </svg>
    );
  }
  if (label.includes("روز")) {
    return (
      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
        <path
          fillRule="evenodd"
          d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z"
          clipRule="evenodd"
        />
      </svg>
    );
  }
  if (
    label.includes("سهم") ||
    label.includes("نرخ") ||
    label.includes("درصد") ||
    label.includes("میانگین")
  ) {
    return (
      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
        <path
          fillRule="evenodd"
          d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
          clipRule="evenodd"
        />
      </svg>
    );
  }
  return (
    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
      <path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" />
    </svg>
  );
}

export function ReviewAnalysisView() {
  const initial = useMemo(() => analysisMemory.state ?? ANALYSIS_DEFAULTS, []);
  const [axis, setAxis] = useState<AnalysisAxis>(initial.axis);
  const [key, setKey] = useState<OversightAnalysisKey>(initial.key);
  const [filters, setFilters] = useState<AnalysisFilterValues>(initial.filters);
  const [period, setPeriod] = useState<OversightAnalysisPeriodUnit>(
    initial.period,
  );
  const [impact, setImpact] = useState(initial.impact);
  const [holidays, setHolidays] = useState<string[]>(initial.holidays);
  const [holidayText, setHolidayText] = useState(initial.holidayText);
  const [hidden, setHidden] = useState(initial.hidden);
  const [view, setView] = useState<"charts" | "maps">("charts");

  const { orgId } = usePanelScope();

  const [officerOptions, setOfficerOptions] = useState<
    Array<{ value: string; label: string }>
  >([]);
  const [officerError, setOfficerError] = useState(false);

  const [model, setModel] = useState<OversightAnalysisModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const refreshPending = useRef(false);
  const mapCaptureRef = useRef<(() => void) | null>(null);

  // Session memory only: every applied choice survives chart/axis switches and
  // remounts, and nothing is written to storage or the URL.
  useEffect(() => {
    analysisMemory.save({
      axis,
      key,
      filters,
      period,
      impact,
      holidays,
      holidayText,
      hidden,
    });
  }, [axis, key, filters, period, impact, holidays, holidayText, hidden]);

  useEffect(() => {
    let cancelled = false;
    void getPatrolOfficers({
      set: { page: 1, limit: 200, is_active: true },
      get: { _id: 1, first_name: 1, last_name: 1, personnel_code: 1 },
    })
      .then((response) => {
        if (cancelled) return;
        const options: Array<{ value: string; label: string }> = [];
        for (const row of toRows(response)) {
          const id = row._id;
          if (typeof id !== "string") continue;
          const fullName = [row.first_name, row.last_name]
            .filter(
              (part): part is string =>
                typeof part === "string" && Boolean(part.trim()),
            )
            .join(" ")
            .trim();
          const code = typeof row.personnel_code === "string"
            ? row.personnel_code.trim()
            : "";
          const label = fullName
            ? code
              ? `${fullName} (${code})`
              : fullName
            : code || id;
          options.push({ value: id, label });
        }
        setOfficerOptions(options);
      })
      .catch(() => {
        if (!cancelled) setOfficerError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const officerNames = useMemo(
    () =>
      Object.fromEntries(
        officerOptions.map((option) => [option.value, option.label]),
      ),
    [officerOptions],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const request = toAnalysisRequest(
      { key, filters, period, impact, holidays },
      orgId,
    );
    void fetchOversightAnalysis(request)
      .then((result) => {
        if (cancelled) return;
        setModel(result);
        if (refreshPending.current) {
          refreshPending.current = false;
          toast.success(ANALYSIS_REFRESH_MESSAGE);
        }
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        refreshPending.current = false;
        setError(getPatrolErrorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [key, filters, period, impact, holidays, orgId, reloadToken]);

  const selectAxis = useCallback((nextAxis: AnalysisAxis) => {
    setAxis(nextAxis);
    setKey(ANALYSIS_TABS[nextAxis][0].key);
  }, []);

  const handleApply = useCallback(
    (next: AnalysisFilterValues, nextHolidays: string[], nextText: string) => {
      setFilters(next);
      setHolidays(nextHolidays);
      setHolidayText(nextText);
    },
    [],
  );

  const handleReset = useCallback(() => {
    setFilters({});
  }, []);

  const handleRefresh = useCallback(() => {
    refreshPending.current = true;
    setReloadToken((token) => token + 1);
  }, []);

  const handleExport = useCallback(() => {
    if (!model) return;
    const csv = buildAnalysisCsv(model);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = analysisCsvFilename(model.analysis);
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }, [model]);

  const chips = useMemo(
    () => analysisFilterChips(filters, officerNames),
    [filters, officerNames],
  );
  const temporal = axisForChart(key) === "temporal";
  const ready = model !== null && model.analysis === key;

  return (
    <div className="flex flex-col gap-5 lg:flex-row">
      {!hidden && (
        <div className="w-full lg:w-80 lg:flex-shrink-0">
          <AnalysisFilters
            analysis={key}
            filters={filters}
            holidayText={holidayText}
            officerOptions={officerOptions}
            officerError={officerError}
            loading={loading}
            onApply={handleApply}
            onReset={handleReset}
          />
        </div>
      )}

      <div className="min-w-0 flex-1">
        {/* Header */}
        <div className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-fg">
                {view === "maps" ? "نقشه تصادفات" : ANALYSIS_CHART_LABELS[key]}
              </h1>
              <p className="text-sm text-fg-muted mt-1">
                {view === "maps"
                  ? "نمایش جغرافیایی تصادفات تأییدشده و تکمیل‌شده با قابلیت فیلتر و تحلیل مکانی"
                  : ANALYSIS_DESCRIPTIONS[key]}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {view === "maps" && (
                <button
                  type="button"
                  onClick={() => mapCaptureRef.current?.()}
                  className="flex items-center gap-2 bg-brand text-on-brand px-4 py-2 rounded-lg hover:bg-brand-hover transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10"
                    />
                  </svg>
                  <span>ارسال برای مقایسه</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                className="flex items-center gap-2 bg-green-600 text-on-brand px-4 py-2 rounded-lg hover:bg-green-700 disabled:bg-line-strong disabled:text-fg-muted disabled:cursor-not-allowed transition-colors"
              >
                {loading ? (
                  <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="m4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                )}
                {loading ? "در حال بارگذاری..." : "بارگذاری مجدد"}
              </button>
              {view === "charts" && model && (
                <button
                  type="button"
                  onClick={handleExport}
                  className="flex items-center gap-2 bg-brand text-on-brand px-4 py-2 rounded-lg hover:bg-brand-hover transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  دانلود CSV
                </button>
              )}
              <button
                type="button"
                onClick={() => setHidden((value) => !value)}
                className="flex items-center gap-2 bg-surface-sunken text-fg px-4 py-2 rounded-lg hover:bg-surface-sunken transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 100 4m0-4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 100 4m0-4v2m0-6V4"
                  />
                </svg>
                {hidden ? "نمایش فیلتر" : "مخفی کردن فیلتر"}
              </button>
            </div>
          </div>
        </div>

        {/* Navigation tabs — same structure as ChartNavigation */}
        <div className="bg-surface border border-line rounded-lg mb-6 overflow-hidden">
          {/* Breadcrumbs + Back to Panel */}
          <div className="px-6 py-3 border-b border-line flex flex-wrap items-center justify-between gap-3">
            <nav className="flex" aria-label="Breadcrumb">
              <ol className="flex items-center space-x-2 space-x-reverse">
                <li className="flex items-center">
                  <Link
                    href={patrolManagerRoutes.root()}
                    className="text-sm font-medium text-fg hover:text-brand-fg transition-colors"
                  >
                    پنل مدیریت
                  </Link>
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-fg-faint mx-2" fill="currentColor" viewBox="0 0 20 20">
                    <path
                      fillRule="evenodd"
                      d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <Link
                    href={patrolManagerRoutes.analysis()}
                    className="text-sm font-medium text-fg hover:text-brand-fg transition-colors"
                  >
                    تحلیل‌ها
                  </Link>
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-fg-faint mx-2" fill="currentColor" viewBox="0 0 20 20">
                    <path
                      fillRule="evenodd"
                      d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                  {view === "maps" ? (
                    <span className="text-sm font-medium text-fg-muted">نقشه تصادفات</span>
                  ) : (
                    <span className="text-sm font-medium text-fg-muted">
                      {ANALYSIS_CHART_LABELS[key]}
                    </span>
                  )}
                </li>
              </ol>
            </nav>
            <Link
              href={patrolManagerRoutes.root()}
              className="flex items-center gap-2 rounded-lg border border-line bg-surface-sunken px-3 py-1.5 text-sm font-medium text-fg hover:bg-surface-hover transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M14 5l7 7m0 0l-7 7m7-7H3"
                />
              </svg>
              بازگشت به پنل
            </Link>
          </div>

          <div className="px-6 border-b border-line">
            <nav className="flex space-x-8 space-x-reverse" aria-label="نمایش تحلیل">
              <button
                type="button"
                onClick={() => setView("charts")}
                className={`flex items-center gap-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                  view === "charts"
                    ? "border-blue-500 text-brand-fg"
                    : "border-transparent text-fg-muted hover:text-fg hover:border-line-strong"
                }`}
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" />
                </svg>
                نمودارها
              </button>
              <button
                type="button"
                onClick={() => setView("maps")}
                className={`flex items-center gap-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                  view === "maps"
                    ? "border-blue-500 text-brand-fg"
                    : "border-transparent text-fg-muted hover:text-fg hover:border-line-strong"
                }`}
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M12 1.586l-4 4v12.828l4-4V1.586zM3.707 3.293A1 1 0 002 4v10a1 1 0 00.293.707L6 18.414V5.586L3.707 3.293zM17.707 5.293L14 1.586v12.828l2.293 2.293A1 1 0 0018 16V6a1 1 0 00-.293-.707z"
                    clipRule="evenodd"
                  />
                </svg>
                نقشه‌ها
              </button>
            </nav>
          </div>

          <div className="px-6 py-3 bg-canvas border-b border-line">
            <nav
              className="flex flex-wrap space-x-6 space-x-reverse gap-y-2"
              role="tablist"
              aria-label="محور تحلیل"
            >
              {(Object.keys(ANALYSIS_AXIS_LABELS) as AnalysisAxis[]).map(
                (item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={axis === item}
                    onClick={() => selectAxis(item)}
                    className={`py-2 px-3 rounded-md text-sm font-medium transition-colors ${
                      axis === item
                        ? "bg-brand-soft text-brand-fg"
                        : "text-fg-muted hover:text-fg hover:bg-surface-hover"
                    }`}
                  >
                    {ANALYSIS_AXIS_LABELS[item]}
                  </button>
                ),
              )}
            </nav>
          </div>

          {view === "charts" && (
            <div className="px-6 py-3 bg-canvas">
              <nav
                className="flex flex-wrap space-x-4 space-x-reverse gap-y-2"
                aria-label="نمودارها"
              >
                <span className="text-sm font-medium text-fg py-2">نمودارها:</span>
                {chartsForAxis(axis).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={key === tab.key}
                    onClick={() => setKey(tab.key)}
                    className={`py-2 px-3 rounded-md text-sm transition-colors ${
                      key === tab.key
                        ? "bg-brand-soft text-brand-fg font-medium"
                        : "text-fg-muted hover:text-fg hover:bg-surface-hover"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </nav>
            </div>
          )}
        </div>

        {/* Applied Filters Display */}
        <div className="tint-brand bg-tint-soft border border-brand-border rounded-xl p-6 shadow-sm mb-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 bg-brand-soft rounded-full flex items-center justify-center">
              <svg
                className="w-4 h-4 text-brand-fg"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-fg tracking-tight">
              فیلترهای اعمال شده
            </h3>
            <span className="inline-flex items-center gap-1 bg-brand-soft text-brand-fg text-xs px-2.5 py-1 rounded-full font-medium shadow-sm">
              {toPersianDigits(chips.length)} فیلتر فعال
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {chips.map((chip) => (
              <span
                key={chip}
                className="inline-block text-xs px-3 py-1 rounded-full font-medium bg-brand-soft text-brand-fg transition-all duration-200 hover:scale-105 hover:shadow-sm cursor-default"
              >
                {chip}
              </span>
            ))}
            {chips.length === 0 && (
              <span className="inline-block text-xs px-3 py-1 rounded-full font-medium bg-brand-soft text-brand-fg">
                همه بازه‌های زمانی و دسته‌ها
              </span>
            )}
          </div>
        </div>

        {view === "maps" ? (
          <AnalysisMapView
            filters={filters}
            orgId={orgId}
            reloadToken={reloadToken}
            captureRef={mapCaptureRef}
          />
        ) : error ? (
          <RetryErrorBox message={error} onRetry={handleRefresh} />
        ) : ready ? (
          <div className="space-y-6">
            {/* Loaded banner — same callout as /charts pages */}
            {!loading && (
              <div className="bg-success-soft border border-success-border rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <svg className="w-5 h-5 text-success-fg" fill="currentColor" viewBox="0 0 20 20">
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <h3 className="font-medium text-success-fg">داده‌ها بارگذاری شد</h3>
                </div>
                <p className="text-sm text-success-fg">
                  تحلیل «{ANALYSIS_CHART_LABELS[key]}» با مجموع{" "}
                  {formatNumber(model.total)} تصادف آماده است.
                </p>
              </div>
            )}

            {/* KPI cards — same style as /charts pages */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {model.kpis.map((kpi, index) => {
                const tone = KPI_TONES[index % KPI_TONES.length];
                return (
                  <div
                    key={kpi.label}
                    className="bg-surface rounded-lg shadow-sm p-6"
                  >
                    <div className="flex items-center">
                      <div className="flex-shrink-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center ${tone.box}`}
                        >
                          <span className={tone.icon}>
                            <KpiIcon label={kpi.label} />
                          </span>
                        </div>
                      </div>
                      <div className="mr-4 min-w-0">
                        <div className="text-sm font-medium text-fg-muted">
                          {kpi.label}
                        </div>
                        <div className="text-2xl font-bold text-fg break-words">
                          {kpi.value}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Analysis description — same banner as /charts pages */}
            <div className="bg-success-soft border border-success-border rounded-lg p-4">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0">
                  <svg className="w-6 h-6 text-success-fg" fill="currentColor" viewBox="0 0 20 20">
                    <path
                      fillRule="evenodd"
                      d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                      clipRule="evenodd"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="font-medium text-success-fg mb-2">درباره این تحلیل</h3>
                  <p className="text-sm text-success-fg">
                    {ANALYSIS_DESCRIPTIONS[key]} منبع داده‌ها، تصادفات تأییدشده در
                    انتظار تکمیل و تکمیل‌شدهٔ ثبت‌شده در سامانه است.
                  </p>
                </div>
              </div>
            </div>

            {model.empty && (
              <Notice tone="amber">
                هیچ تصادف تأییدشده‌ای مطابق فیلترهای انتخابی وجود ندارد.
              </Notice>
            )}

            {temporal && (
              <div className="bg-surface rounded-lg shadow-sm p-4 flex flex-wrap items-end gap-4">
                <label className="flex flex-col gap-1.5 text-sm font-medium text-fg-muted">
                  <span>تفکیک زمانی</span>
                  <select
                    value={period}
                    onChange={(event) =>
                      setPeriod(
                        event.target.value === "year" ? "year" : "month",
                      )}
                    className={SELECT_CLASS}
                  >
                    <option value="month">ماهانه</option>
                    <option value="year">سالانه</option>
                  </select>
                </label>
                {key === "impact" && (
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-fg-muted">
                    <span>نوع برخورد در نمودار</span>
                    <select
                      value={impact}
                      onChange={(event) => setImpact(event.target.value)}
                      className={SELECT_CLASS}
                    >
                      <option value="all">همه انواع برخورد</option>
                      {ANALYSIS_COLLISIONS.map((collision) => (
                        <option key={collision} value={collision}>
                          {collision}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}

            <AnalysisCharts
              chart={model.chart}
              title={ANALYSIS_CHART_LABELS[key]}
              description={ANALYSIS_DESCRIPTIONS[key]}
              loading={loading}
            />

            {/* Data table — same card style as /charts pages */}
            <div className="bg-surface rounded-lg shadow-sm">
              <div className="p-6 border-b border-line">
                <h2 className="text-xl font-bold text-fg">جدول داده‌های نمودار</h2>
                <p className="text-sm text-fg-muted mt-1">
                  جزئیات عددی داده‌های نمایش‌داده‌شده در نمودار
                </p>
              </div>
              <div className="p-6">
                <AnalysisTable table={model.table} />
              </div>
            </div>
          </div>
        ) : (
          <PageSkeleton blocks={[96, 220, 260]} />
        )}
      </div>
    </div>
  );
}
