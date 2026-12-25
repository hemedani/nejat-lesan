"use client";

import { Fragment } from "react";

import type { OversightAnalysisChart } from "@/services/report-sources";
import { toPersianDigits } from "@/utils/review-analysis";
import { usePalette, type Palette } from "@/utils/use-theme-palette";

const seriesColour = (palette: Palette, index: number): string =>
  palette[`chart-${(index % 8) + 1}` as keyof Palette];

const countLabel = (value: number): string => value.toLocaleString("fa-IR");

const percentLabel = (value: number): string =>
  `${toPersianDigits(value.toFixed(1))}٪`;

export function AnalysisCharts({ chart }: { chart: OversightAnalysisChart }) {
  const palette = usePalette();

  if (chart.kind === "heatmap") {
    const max = Math.max(1, ...chart.matrix.flat());
    return (
      <div
        className="overflow-x-auto"
        role="img"
        aria-label="نقشه حرارتی ساعت و روز هفته"
      >
        <div
          className="grid min-w-max gap-1 text-center text-[10px]"
          style={{
            gridTemplateColumns: "auto repeat(24, minmax(1.9rem, 1fr))",
          }}
        >
          <div />
          {chart.hours.map((hour) => (
            <div key={hour} className="text-fg-faint">
              {toPersianDigits(String(hour).padStart(2, "0"))}
            </div>
          ))}
          {chart.days.map((day, dayIndex) => (
            <Fragment key={day}>
              <div className="flex items-center justify-start pl-2 text-[11px] text-fg-muted">
                {day}
              </div>
              {chart.matrix[dayIndex].map((count, hourIndex) => (
                <div
                  key={`${day}-${hourIndex}`}
                  title={`${day}، ساعت ${toPersianDigits(hourIndex)}: ${
                    countLabel(count)
                  }`}
                  className="relative flex h-8 items-center justify-center rounded-md"
                  style={{
                    background: count > 0
                      ? undefined
                      : palette["surface-sunken"],
                  }}
                >
                  {count > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-md"
                      style={{
                        background: palette["chart-1"],
                        opacity: 0.18 + 0.82 * (count / max),
                      }}
                    />
                  )}
                  <span
                    className="relative"
                    style={{
                      color: count > 0
                        ? palette["on-brand"]
                        : palette["fg-muted"],
                    }}
                  >
                    {toPersianDigits(count)}
                  </span>
                </div>
              ))}
            </Fragment>
          ))}
        </div>
      </div>
    );
  }

  if (chart.kind === "hbar") {
    const max = Math.max(1, ...chart.items.map((item) => item.count));
    return (
      <div className="space-y-2">
        {chart.items.map((item) => (
          <div
            key={item.label}
            className="grid grid-cols-[minmax(7rem,15rem)_minmax(0,1fr)_auto] items-center gap-2 text-xs"
            title={`${item.label}: ${countLabel(item.count)}`}
          >
            <span className="truncate text-fg-muted">{item.label}</span>
            <div
              className="h-2.5 overflow-hidden rounded-full"
              style={{ background: palette["surface-sunken"] }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${(item.count / max) * 100}%`,
                  background: palette["chart-1"],
                }}
              />
            </div>
            <span className="whitespace-nowrap tabular-nums text-fg-muted">
              {countLabel(item.count)} ·{" "}
              {item.share === null ? "—" : percentLabel(item.share)}
            </span>
          </div>
        ))}
      </div>
    );
  }

  const stacked = chart.kind === "stacked-bar";
  const isPercent = chart.series.some((series) =>
    series.name.includes("درصد")
  );
  const allValues = chart.series.flatMap((series) =>
    series.values.filter((value): value is number => value !== null)
  );
  const max = isPercent ? 100 : Math.max(1, ...allValues);
  const periodTotals = chart.categories.map((_, index) =>
    chart.series.reduce(
      (sum, series) => sum + (series.values[index] ?? 0),
      0,
    )
  );
  const maxTotal = Math.max(1, ...periodTotals);
  const formatValue = (value: number) =>
    isPercent ? percentLabel(value) : countLabel(value);

  return (
    <div
      role="img"
      aria-label={stacked
        ? "نمودار انباشته انواع برخورد در هر دوره؛ جزئیات در جدول"
        : "نمودار ستونی؛ داده‌های دقیق در جدول زیر"}
    >
      <div className="mb-4 flex flex-wrap items-center gap-4">
        {chart.series.map((series, seriesIndex) => (
          <span
            key={series.name}
            className="inline-flex items-center gap-1.5 text-xs text-fg-muted"
          >
            <i
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ background: seriesColour(palette, seriesIndex) }}
            />
            {series.name}
          </span>
        ))}
      </div>

      <div className="flex items-end gap-4 overflow-x-auto pb-2">
        {chart.categories.map((category, categoryIndex) => (
          <div
            key={category}
            className="flex min-w-[3.5rem] flex-1 flex-col items-center gap-1"
          >
            <div className="flex h-48 w-full items-end justify-center gap-1">
              {stacked
                ? (
                  <div className="flex h-full w-8 flex-col justify-end">
                    {chart.series.map((series, seriesIndex) => {
                      const value = series.values[categoryIndex];
                      if (value === null || value <= 0) return null;
                      return (
                        <div
                          key={series.name}
                          title={`${category} · ${series.name}: ${
                            formatValue(value)
                          }`}
                          className="flex w-full items-center justify-center overflow-hidden text-[9px] leading-none"
                          style={{
                            height: `${(value / maxTotal) * 100}%`,
                            background: seriesColour(palette, seriesIndex),
                            color: palette["on-brand"],
                          }}
                        >
                          {value > 0 ? formatValue(value) : ""}
                        </div>
                      );
                    })}
                  </div>
                )
                : chart.series.map((series, seriesIndex) => {
                  const value = series.values[categoryIndex];
                  const height = value === null ? 0 : (value / max) * 100;
                  return (
                    <div
                      key={series.name}
                      className="flex h-full w-6 flex-col items-center justify-end"
                      title={`${category} · ${series.name}: ${
                        value === null ? "—" : formatValue(value)
                      }`}
                    >
                      {value === null
                        ? (
                          <span className="text-[10px] text-fg-faint">—</span>
                        )
                        : (
                          <>
                            <span className="text-[9px] leading-3 text-fg-faint">
                              {value > 0 ? formatValue(value) : ""}
                            </span>
                            <div
                              className="w-full rounded-t"
                              style={{
                                height: `${height}%`,
                                background: seriesColour(palette, seriesIndex),
                              }}
                            />
                          </>
                        )}
                    </div>
                  );
                })}
            </div>
            <span className="text-[10px] text-fg-faint">{category}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
