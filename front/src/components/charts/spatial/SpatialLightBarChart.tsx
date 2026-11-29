"use client";

import React, { useState, useMemo } from "react";
import dynamic from "next/dynamic";
import { useChartTheme } from "@/utils/chart-theme";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

interface SpatialLightBarChartProps {
  data: {
    categories: string[];
    series: Array<{
      name: string;
      data: number[];
    }>;
  } | null;
  isLoading: boolean;
}

const COLORS = [
  "#F59E0B",
  "#3B82F6",
  "#1E40AF",
  "#F97316",
  "#DC2626",
  "#8B5CF6",
  "#10B981",
];

const sortData = (
  categories: string[],
  series: Array<{ name: string; data: number[] }>,
  visible: Set<number>,
) => {

  const totals = categories.map((_, ci) => {
    let t = 0;
    for (let si = 0; si < series.length; si++) if (visible.has(si)) t += series[si].data[ci];
    return t;
  });
  const order = totals
    .map((t, i) => ({ t, i }))
    .sort((a, b) => b.t - a.t)
    .map((x) => x.i);
  return {
    categories: order.map((i) => categories[i]),
    series: series.map((s) => ({ name: s.name, data: order.map((i) => s.data[i]) })),
  };
};

const SpatialLightBarChart: React.FC<SpatialLightBarChartProps> = ({ data, isLoading }) => {
  const chartTheme = useChartTheme();
  const [hidden, setHidden] = useState<Set<number>>(new Set());

  const displayData = useMemo(() => {
    if (!data || !data.categories || !data.series) return data;
    const filtered = data.series.filter((_, i) => !hidden.has(i));
    if (filtered.length === 0) return { categories: data.categories, series: [] };
    return sortData(data.categories, filtered, new Set(filtered.map((_, i) => i)));
  }, [data, hidden]);

  const seriesColors = useMemo(() => {
    if (!data) return COLORS;
    const visible = data.series.map((_, i) => i).filter((i) => !hidden.has(i));
    if (visible.length === 0) return COLORS;
    return visible.map((i) => COLORS[i % COLORS.length]);
  }, [data, hidden]);

  if (isLoading) {
    return (
      <div className="bg-surface rounded-lg shadow-sm p-6">
        <div className="animate-pulse">
          <div className="h-6 bg-surface-sunken rounded w-1/3 mb-4" />
          <div className="h-64 bg-surface-sunken rounded" />
        </div>
      </div>
    );
  }

  if (!displayData || !displayData.categories || !displayData.series) {
    return (
      <div className="bg-surface rounded-lg shadow-sm p-6">
        <h3 className="text-lg font-semibold text-fg mb-4">
          شمار تصادفات به تفکیک وضعیت روشنایی
        </h3>
        <div className="text-center py-8">
          <p className="text-fg-muted">داده‌ای برای نمایش موجود نیست</p>
        </div>
      </div>
    );
  }

  const chartOptions = {
    chart: {
      type: "bar" as const,
      height: 350,
      stacked: true,
      toolbar: {
        show: true,
        tools: {
          download: true,
          selection: false,
          zoom: false,
          zoomin: false,
          zoomout: false,
          pan: false,
          reset: false,
        },
      },
      fontFamily: "inherit",
      foreColor: chartTheme.label,
      background: "transparent",
      animations: {
        enabled: true,
        easing: "easeout" as const,
        speed: 500,
        dynamicAnimation: { enabled: true, speed: 400 },
      },
    },
    plotOptions: {
      bar: {
        horizontal: false,
        dataLabels: {
          total: {
            enabled: true,
            style: { fontSize: "12px", fontWeight: 600, color: chartTheme.label },
          },
        },
      },
    },
    dataLabels: { enabled: false },
    xaxis: {
      categories: displayData.categories,
      labels: { style: { fontSize: "12px", colors: chartTheme.label } },
    },
    yaxis: {
      title: {
        text: "تعداد تصادفات",
        style: { fontSize: "14px", fontWeight: 600, color: chartTheme.label },
      },
      labels: {
        style: { fontSize: "12px", colors: chartTheme.label },
      },
    },
    legend: { show: false },
    fill: { opacity: 1 },
    colors: seriesColors,
    grid: { show: true, borderColor: chartTheme.grid, strokeDashArray: 0, position: "back" as const },
    tooltip: { y: { formatter: (val: number) => val + " تصادف" } },
  };

  const handleToggle = (index: number) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <div className="bg-surface rounded-lg shadow-sm p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-fg">شمار تصادفات به تفکیک وضعیت روشنایی</h3>
        <div className="flex items-center gap-2 text-sm text-fg-muted">
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M3 3a1 1 0 000 2v8a2 2 0 002 2h2.586l-1.293 1.293a1 1 0 101.414 1.414L10 15.414l2.293 2.293a1 1 0 001.414-1.414L12.414 15H15a2 2 0 002-2V5a1 1 0 100-2H3zm11.707 4.707a1 1 0 00-1.414-1.414L10 9.586 8.707 8.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
              clipRule="evenodd"
            />
          </svg>
          نمودار ستونی انباشته
        </div>
      </div>

      <div className="flex justify-center gap-2 flex-wrap mb-4">
        {data?.series.map((s, i) => {
          const vis = !hidden.has(i);
          const c = COLORS[i % COLORS.length];
          return (
            <button
              key={s.name}
              onClick={() => handleToggle(i)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition-all duration-300 select-none ${
                vis
                  ? "bg-surface-sunken text-fg hover:bg-surface-sunken hover:shadow-sm"
                  : "bg-canvas text-fg-faint hover:bg-surface-hover"
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${vis ? "" : "opacity-30"}`}
                style={{ backgroundColor: c }}
              />
              <span className={vis ? "" : "line-through opacity-50"}>{s.name}</span>
              {!vis && (
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
                </svg>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-4">
        <Chart options={chartOptions} series={displayData.series} type="bar" height={350} />
      </div>

      <div className="mt-4 pt-4 border-t border-line">
        <div className="bg-warning-soft rounded-lg p-3 text-xs text-amber-800 leading-relaxed">
          <p className="font-semibold mb-1">نحوه تحلیل نمودار ستونی:</p>
          <p>این نمودار تعداد تصادفات را بر اساس وضعیت روشنایی (روز، شب، طلوع و غروب آفتاب) در هر منطقه نشان می‌دهد:</p>
          <ul className="list-disc list-inside mt-1 space-y-0.5">
            <li>ستون‌های زرد بلند = تصادفات روز بالا (مناطق با روشنایی کافی و شرایط ایمن)</li>
            <li>ستون‌های آبی تیره بلند = تصادفات شب بالا (نیازمند بهبود روشنایی معابر)</li>
            <li>ستون‌های نارنجی بلند = تصادفات طلوع آفتاب بالا (نیاز به هشدار رانندگان)</li>
            <li>ستون‌های قرمز بلند = تصادفات غروب آفتاب بالا (خطر گذار از روز به شب)</li>
            <li>مقایسه سهم هر وضعیت روشنایی بین مناطق برای اولویت‌بندی بهبود زیرساخت</li>
            <li>مناطقی با نسبت بالا تصادفات شب نیاز به نصب یا تعمیر چراغ‌های خیابانی دارند</li>
            <li>مناطقی با نسبت بالا تصادفات طلوع/غروب ممکن است نیاز به علائم هشدار دهنده داشته باشند</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default SpatialLightBarChart;

