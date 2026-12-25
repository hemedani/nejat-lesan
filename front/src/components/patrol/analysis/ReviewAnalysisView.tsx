"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";

import { fetchOversightAnalysis } from "@/app/actions/incident_report/getOversightAnalysis";
import { getPatrolOfficers } from "@/app/actions/user/getPatrolOfficers";
import { Button } from "@/components/atoms/Button";
import { AnalysisCharts } from "@/components/patrol/analysis/AnalysisCharts";
import { AnalysisFilters } from "@/components/patrol/analysis/AnalysisFilters";
import { AnalysisTable } from "@/components/patrol/analysis/AnalysisTable";
import {
  Notice,
  PageSkeleton,
  PanelCard,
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

const CHIP_CLASS =
  "rounded-full border border-line bg-surface-sunken px-3 py-1 text-xs text-fg-muted";

const tabClass = (active: boolean): string =>
  active
    ? "rounded-xl border px-3 py-2 text-xs transition tint-brand border-tint-border bg-tint-soft text-tint-fg"
    : "rounded-xl border border-line px-3 py-2 text-xs text-fg-muted transition hover:bg-surface-hover hover:text-fg";

const SELECT_CLASS =
  "rounded-xl border border-line bg-surface-sunken px-3 py-2 text-sm text-fg outline-none focus:border-line-focus";

const toRows = (response: unknown): Array<Record<string, unknown>> => {
  const body = unwrapApiResponse<unknown>(response);
  if (Array.isArray(body)) return body as Array<Record<string, unknown>>;
  if (body && typeof body === "object") {
    const rows = (body as { rows?: unknown }).rows;
    if (Array.isArray(rows)) return rows as Array<Record<string, unknown>>;
  }
  return [];
};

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
    <div className="space-y-4">
      <p className="text-xs text-fg-faint">
        تحلیل‌ها › نمودارها › {ANALYSIS_AXIS_LABELS[axis]} ›{" "}
        {ANALYSIS_CHART_LABELS[key]}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          aria-pressed="true"
          className="tint-brand border-tint-border bg-tint-soft text-tint-fg"
        >
          نمودارها
        </Button>
        <Button
          variant="neutral"
          size="sm"
          disabled
          title="خارج از محدوده این نسخه"
        >
          نقشه‌ها
        </Button>
      </div>

      <div
        className="flex flex-wrap items-center gap-2"
        role="tablist"
        aria-label="محور تحلیل"
      >
        {(Object.keys(ANALYSIS_AXIS_LABELS) as AnalysisAxis[]).map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={axis === item}
            onClick={() => selectAxis(item)}
            className={tabClass(axis === item)}
          >
            {ANALYSIS_AXIS_LABELS[item]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <strong className="text-xs text-fg-muted">نمودارها:</strong>
        {chartsForAxis(axis).map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={key === tab.key}
            onClick={() => setKey(tab.key)}
            className={tabClass(key === tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-5 lg:flex-row">
        {!hidden && (
          <div className="lg:w-80 lg:shrink-0">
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

        <section className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-fg">
                {ANALYSIS_CHART_LABELS[key]}
              </h1>
              <p className="mt-1 text-sm text-fg-faint">
                {ANALYSIS_DESCRIPTIONS[key]}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setHidden((value) => !value)}
              >
                {hidden ? "نمایش فیلتر" : "مخفی کردن فیلتر"}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={loading || !model}
                onClick={handleExport}
              >
                دانلود CSV
              </Button>
              <Button variant="secondary" size="sm" onClick={handleRefresh}>
                بارگذاری مجدد
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-surface/75 p-4 shadow-xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <strong className="text-sm text-fg">فیلترهای اعمال شده</strong>
              <small className="text-xs text-fg-faint">
                {toPersianDigits(chips.length)} فیلتر فعال
              </small>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className={CHIP_CLASS}>آزادراه اهواز – بندر امام</span>
              <span className={CHIP_CLASS}>فقط تصادفات تأییدشده</span>
              {chips.map((chip) => (
                <span key={chip} className={CHIP_CLASS}>
                  {chip}
                </span>
              ))}
              {chips.length === 0 && (
                <span className={CHIP_CLASS}>
                  همه بازه‌های زمانی و دسته‌ها
                </span>
              )}
            </div>
          </div>

          {error
            ? <RetryErrorBox message={error} onRetry={handleRefresh} />
            : ready
            ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {model.kpis.map((kpi) => (
                    <div
                      key={kpi.label}
                      className="rounded-2xl border border-line bg-surface/75 p-4 shadow-xl"
                    >
                      <span className="block text-xs text-fg-faint">
                        {kpi.label}
                      </span>
                      <strong className="mt-1 block text-lg font-bold text-fg">
                        {kpi.value}
                      </strong>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-fg-faint">
                  منبع: تصادفات تأییدشده در انتظار تکمیل و تکمیل‌شدهٔ ثبت‌شده
                  در سامانه.
                </p>

                {model.empty && (
                  <Notice tone="amber">
                    هیچ تصادف تأییدشده‌ای مطابق فیلترهای انتخابی وجود ندارد.
                  </Notice>
                )}

                <PanelCard title={ANALYSIS_CHART_LABELS[key]}>
                  {temporal && (
                    <div className="mb-4 flex flex-wrap items-end gap-4">
                      <label className="flex flex-col gap-1.5 text-xs text-fg-muted">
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
                        <label className="flex flex-col gap-1.5 text-xs text-fg-muted">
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
                  <AnalysisCharts chart={model.chart} />
                </PanelCard>

                <PanelCard title="جدول داده‌های نمودار">
                  <AnalysisTable table={model.table} />
                </PanelCard>
              </>
            )
            : <PageSkeleton blocks={[96, 220, 260]} />}
        </section>
      </div>
    </div>
  );
}
