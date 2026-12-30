"use client";

import dynamic from "next/dynamic";
import type { ApexOptions } from "apexcharts";

import type { OversightAnalysisChart } from "@/services/report-sources";
import { useChartTheme, type ChartTheme } from "@/utils/chart-theme";
import { formatNumber } from "@/utils/formatters";
import { toPersianDigits } from "@/utils/review-analysis";

// Dynamically import ApexCharts to avoid SSR issues
const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

const CHART_HEIGHT = 400;

const KIND_LABELS: Record<OversightAnalysisChart["kind"], string> = {
  "grouped-bar": "نمودار ستونی",
  bar: "نمودار ستونی",
  "stacked-bar": "نمودار انباشته",
  heatmap: "نمودار حرارتی",
  hbar: "نمودار میله‌ای",
};

const HEATMAP_INTERPRETATION = [
  "هر خانه نشان‌دهنده تعداد تصادفات در ساعت مشخص از روز مشخص است",
  "رنگ‌های روشن‌تر نشان‌دهنده تعداد تصادفات کمتر و رنگ‌های تیره‌تر نشان‌دهنده تعداد بیشتر هستند",
  "برای مشاهده جزئیات هر خانه، نشانگر موس را روی آن قرار دهید",
  "این نمودار برای شناسایی الگوهای زمانی تصادفات مفید است",
];

type StatTone = "neutral" | "danger" | "success" | "brand";

type ChartStat = {
  label: string;
  value: string;
  tone: StatTone;
};

type ChartSummary = {
  stats: ChartStat[];
  keyPoint: string;
  advice: string;
};

const STAT_BOX: Record<StatTone, { box: string; dot: string; label: string; value: string }> = {
  neutral: {
    box: "bg-canvas",
    dot: "bg-surface-hover",
    label: "text-fg",
    value: "text-fg",
  },
  danger: {
    box: "bg-danger-soft",
    dot: "bg-red-500",
    label: "text-danger-fg",
    value: "text-danger-fg",
  },
  success: {
    box: "bg-success-soft",
    dot: "bg-green-500",
    label: "text-success-fg",
    value: "text-success-fg",
  },
  brand: {
    box: "bg-brand-soft",
    dot: "bg-brand",
    label: "text-brand-fg",
    value: "text-brand-fg",
  },
};

const percentText = (part: number, total: number): string => {
  if (total <= 0) return `${toPersianDigits("0")}٪`;
  return `${toPersianDigits(((part / total) * 100).toFixed(1))}٪`;
};

const sum = (values: Array<number | null | undefined>): number =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0);

const argMax = (values: number[]): number => {
  let index = 0;
  for (let i = 1; i < values.length; i++) {
    if (values[i] > values[index]) index = i;
  }
  return index;
};

/** Summary boxes + «تحلیل و بینش» copy derived from the chart's own numbers. */
function summarizeChart(chart: OversightAnalysisChart): ChartSummary | null {
  if (chart.kind === "heatmap") return null;

  if (chart.kind === "hbar") {
    const items = chart.items;
    const total = sum(items.map((item) => item.count));
    const top = items[argMax(items.map((item) => item.count))];
    const topShare = top.share ?? (total > 0 ? (top.count / total) * 100 : 0);
    return {
      stats: [
        { label: "کل تصادفات", value: formatNumber(total), tone: "neutral" },
        { label: "بیشترین دسته", value: formatNumber(top.count), tone: "danger" },
        { label: "تعداد دسته‌ها", value: formatNumber(items.length), tone: "success" },
        {
          label: "سهم بیشترین دسته",
          value: `${toPersianDigits(topShare.toFixed(1))}٪`,
          tone: "brand",
        },
      ],
      keyPoint: `«${top.label}» با ${formatNumber(top.count)} مورد (${toPersianDigits(
        topShare.toFixed(1),
      )}٪ از کل) بیشترین فراوانی را دارد و در صدر فهرست دسته‌ها قرار می‌گیرد.`,
      advice:
        "دسته‌هایی با فراوانی بالا را در اولویت اقدامات پیشگیرانه و ایمن‌سازی قرار دهید.",
    };
  }

  // grouped-bar | bar | stacked-bar
  const categories = chart.categories;
  const isPercent = chart.series.some((series) => series.name.includes("درصد"));
  const totals = categories.map((_, index) =>
    sum(chart.series.map((series) => series.values[index] ?? 0)),
  );
  const total = sum(totals);
  const peakIndex = argMax(totals);
  const peakLabel = categories[peakIndex] ?? "—";
  const peakValue = totals[peakIndex] ?? 0;
  const average = categories.length > 0 ? Math.round(total / categories.length) : 0;

  const seriesTotals = chart.series.map((series) => sum(series.values));

  // Two named series (e.g. تعطیل / غیرتعطیل or شب با روشنایی / شب بدون روشنایی):
  // show each series' total plus its share, exactly like the monthly-holiday card.
  if (chart.series.length === 2 && !isPercent) {
    const [first, second] = chart.series;
    return {
      stats: [
        { label: "کل تصادفات", value: formatNumber(total), tone: "neutral" },
        {
          label: first.name,
          value: formatNumber(seriesTotals[0]),
          tone: "danger",
        },
        {
          label: second.name,
          value: formatNumber(seriesTotals[1]),
          tone: "success",
        },
        {
          label: `نرخ ${first.name}`,
          value: percentText(seriesTotals[0], total),
          tone: "brand",
        },
      ],
      keyPoint: `${percentText(seriesTotals[0], total)} از کل تصادفات در «${first.name}» رخ داده‌اند؛ بیشترین تصادفات در «${peakLabel}» با ${formatNumber(
        peakValue,
      )} مورد ثبت شده است.`,
      advice:
        "در دوره‌هایی با تصادفات بالا، تدابیر ویژه کنترل ترافیک و آگاهی‌رسانی ضروری است.",
    };
  }

  return {
    stats: [
      { label: "کل تصادفات", value: formatNumber(total), tone: "neutral" },
      { label: "بیشترین دوره", value: formatNumber(peakValue), tone: "danger" },
      { label: "میانگین هر دوره", value: formatNumber(average), tone: "success" },
      { label: "تعداد دوره‌ها", value: formatNumber(categories.length), tone: "brand" },
    ],
    keyPoint: `بیشترین تصادفات در «${peakLabel}» با ${formatNumber(
      peakValue,
    )} مورد (${percentText(peakValue, total)} از کل) ثبت شده و میانگین هر دوره ${formatNumber(
      average,
    )} مورد است.`,
    advice:
      "برای دوره‌هایی با تصادفات بالا، تدابیر ویژه کنترل ترافیک و آگاهی‌رسانی ضروری است.",
  };
}

function ChartTypeIcon({ kind }: { kind: OversightAnalysisChart["kind"] }) {
  if (kind === "heatmap") {
    return (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
        />
      </svg>
    );
  }
  if (kind === "hbar") {
    return (
      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
        <path d="M3 4a1 1 0 011-1h9a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h13a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h7a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h11a1 1 0 110 2H4a1 1 0 01-1-1z" />
      </svg>
    );
  }
  return (
    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
      <path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" />
    </svg>
  );
}

function heatmapOptions(
  chart: Extract<OversightAnalysisChart, { kind: "heatmap" }>,
  chartTheme: ChartTheme,
): ApexOptions {
  return {
    chart: {
      type: "heatmap",
      height: 500,
      fontFamily: "inherit",
      toolbar: {
        show: true,
        tools: {
          download: true,
          selection: false,
          pan: false,
          zoom: false,
          zoomin: false,
          zoomout: false,
          reset: false,
        },
      },
    },
    title: {
      text: "شمار تصادفات به تفکیک ساعت - روز هفته",
      align: "center",
      style: {
        fontSize: "18px",
        fontWeight: "bold",
        color: chartTheme.fg,
      },
    },
    plotOptions: {
      heatmap: {
        shadeIntensity: 0.5,
        radius: 4,
        useFillColorAsStroke: false,
        colorScale: {
          ranges: [
            {
              from: 0,
              to: 0,
              name: `بدون تصادف (${formatNumber(0)}-${formatNumber(0)})`,
              color: chartTheme.surfaceSunken,
            },
            {
              from: 1,
              to: 50,
              name: `کم (${formatNumber(1)}-${formatNumber(50)})`,
              color: "#fef3c7",
            },
            {
              from: 51,
              to: 100,
              name: `متوسط (${formatNumber(51)}-${formatNumber(100)})`,
              color: "#fcd34d",
            },
            {
              from: 101,
              to: 500,
              name: `زیاد (${formatNumber(101)}-${formatNumber(500)})`,
              color: "#f59e0b",
            },
            {
              from: 501,
              to: Infinity,
              name: `خیلی زیاد (${formatNumber(501)}+)`,
              color: "#dc2626",
            },
          ],
        },
      },
    },
    dataLabels: {
      enabled: true,
      style: {
        colors: ["#000000"],
        fontSize: "10px",
        fontWeight: "normal",
      },
      formatter: function (val) {
        if (Array.isArray(val)) {
          const firstValue = val[0];
          const numericFirstValue =
            typeof firstValue === "number" ? firstValue : Number(firstValue) || 0;
          return formatNumber(numericFirstValue);
        }
        const numericValue = typeof val === "number" ? val : Number(val) || 0;
        return formatNumber(numericValue);
      },
    },
    xaxis: {
      type: "category",
      categories: chart.hours.map((hour) => formatNumber(hour)),
      title: {
        text: "ساعت",
        style: {
          fontSize: "14px",
          fontWeight: "bold",
          color: chartTheme.label,
        },
      },
      labels: {
        style: {
          fontSize: "12px",
          colors: chartTheme.label,
        },
        formatter: function (val) {
          const numericVal = Number(val);
          if (isNaN(numericVal)) return val;
          return formatNumber(numericVal);
        },
      },
    },
    yaxis: {
      title: {
        text: "روز هفته",
        style: {
          fontSize: "14px",
          fontWeight: "bold",
          color: chartTheme.label,
        },
      },
      labels: {
        style: {
          fontSize: "12px",
          colors: chartTheme.label,
        },
      },
    },
    tooltip: {
      custom: function ({ series, seriesIndex, dataPointIndex, w }) {
        const dayName = w.globals.seriesNames[seriesIndex] || "نامشخص";
        const hour = `${formatNumber(dataPointIndex)}:${formatNumber(0)}${formatNumber(0)}`;
        const value = series[seriesIndex][dataPointIndex] || 0;

        return `
          <div class="bg-surface p-3 border border-line rounded-lg shadow-lg" dir="rtl">
            <div class="font-semibold text-fg mb-1">${dayName}</div>
            <div class="text-sm text-fg-muted mb-1">ساعت: ${hour}</div>
            <div class="text-sm">
              <span class="text-brand-fg font-medium">تعداد تصادفات: </span>
              <span class="font-bold">${formatNumber(value)}</span>
            </div>
          </div>
        `;
      },
    },
    legend: {
      show: true,
      position: "bottom",
      horizontalAlign: "center",
      fontSize: "12px",
      markers: { size: 16 },
    },
    grid: {
      padding: { top: 20, right: 20, bottom: 20, left: 20 },
    },
  };
}

export function AnalysisCharts({
  chart,
  title,
  description,
  loading = false,
}: {
  chart: OversightAnalysisChart;
  title: string;
  description: string;
  loading?: boolean;
}) {
  const chartTheme = useChartTheme();

  if (loading) {
    return (
      <div className="bg-surface rounded-lg shadow-sm p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold text-fg">{title}</h2>
        </div>
        <div className="flex items-center justify-center h-96">
          <div className="flex flex-col items-center gap-4">
            <svg
              className="w-8 h-8 animate-spin text-brand-fg"
              fill="none"
              viewBox="0 0 24 24"
            >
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
            <p className="text-fg-muted">در حال بارگذاری داده‌ها...</p>
          </div>
        </div>
      </div>
    );
  }

  const hasData =
    chart.kind === "heatmap"
      ? chart.days.length > 0 && chart.hours.length > 0
      : chart.kind === "hbar"
        ? chart.items.length > 0
        : chart.categories.length > 0 && chart.series.length > 0;

  if (!hasData) {
    return (
      <div className="bg-surface rounded-lg shadow-sm p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold text-fg">{title}</h2>
        </div>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <svg
              className="w-16 h-16 mx-auto mb-4 text-fg-faint"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z"
                clipRule="evenodd"
              />
            </svg>
            <h3 className="text-lg font-medium text-fg mb-2">داده‌ای یافت نشد</h3>
            <p className="text-fg-muted">
              برای این بازه زمانی و فیلترهای انتخاب شده، داده‌ای موجود نیست.
            </p>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------- heatmap */
  if (chart.kind === "heatmap") {
    const series = chart.days.map((day, dayIndex) => ({
      name: day,
      data: chart.hours.map((hour) => ({
        x: String(hour),
        y: chart.matrix[dayIndex]?.[hour] ?? 0,
      })),
    }));

    return (
      <div className="bg-surface rounded-lg shadow-sm">
        {/* Chart Header */}
        <div className="p-6 border-b border-line">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-fg">{title}</h2>
              <p className="text-sm text-fg-muted mt-1">{description}</p>
            </div>
            <div className="flex items-center gap-2 text-sm text-fg-muted">
              <ChartTypeIcon kind={chart.kind} />
              <span>{KIND_LABELS[chart.kind]}</span>
            </div>
          </div>
        </div>

        {/* Chart Content */}
        <div className="p-6">
          <div className="w-full" dir="ltr">
            <Chart
              options={heatmapOptions(chart, chartTheme)}
              series={series}
              type="heatmap"
              height={500}
            />
          </div>
        </div>

        {/* Chart Description */}
        <div className="p-6 border-t border-line bg-canvas">
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0">
              <svg className="w-6 h-6 text-brand-fg" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
            <div>
              <h3 className="font-medium text-fg mb-2">نحوه تفسیر نمودار</h3>
              <ul className="text-sm text-fg-muted space-y-1">
                {HEATMAP_INTERPRETATION.map((line) => (
                  <li key={line}>• {line}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const summary = summarizeChart(chart);

  const renderChart = () => {
    if (chart.kind === "hbar") {
      const items = chart.items;
      const labels = items.map((item) => item.label);
      const values = items.map((item) => item.count);
      const colors = items.map(
        (_, index) => chartTheme.colors[index % chartTheme.colors.length],
      );
      const height = Math.max(360, items.length * 34 + 120);

      const options: ApexOptions = {
        chart: {
          type: "bar",
          height,
          fontFamily: "inherit",
          foreColor: chartTheme.label,
          background: "transparent",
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
        },
        colors,
        plotOptions: {
          bar: {
            horizontal: true,
            distributed: true,
            borderRadius: 4,
            borderRadiusApplication: "end",
            barHeight: "65%",
          },
        },
        dataLabels: {
          enabled: true,
          style: {
            fontSize: "11px",
            fontWeight: "600",
            colors: [chartTheme.onFill],
          },
          dropShadow: { enabled: false },
          formatter: (val: number, opts) => {
            const item = items[opts.dataPointIndex];
            if (!item) return formatNumber(val);
            const share =
              item.share === null
                ? ""
                : ` · ${toPersianDigits(item.share.toFixed(1))}٪`;
            return `${formatNumber(item.count)}${share}`;
          },
        },
        xaxis: {
          categories: labels,
          title: {
            text: "تعداد تصادفات",
            style: {
              fontSize: "14px",
              fontWeight: 600,
              color: chartTheme.label,
            },
          },
          labels: {
            style: { fontSize: "12px", colors: chartTheme.label },
            formatter: (val: string) => {
              const numeric = Number(val);
              return isNaN(numeric) ? val : formatNumber(Math.round(numeric));
            },
          },
          axisBorder: { color: chartTheme.axisLine },
          axisTicks: { color: chartTheme.axisLine },
        },
        yaxis: {
          labels: {
            style: { fontSize: "12px", colors: chartTheme.label },
            maxWidth: 220,
          },
        },
        grid: {
          borderColor: chartTheme.grid,
          strokeDashArray: 5,
          xaxis: { lines: { show: true } },
          yaxis: { lines: { show: false } },
        },
        legend: { show: false },
        tooltip: {
          theme: chartTheme.mode,
          y: {
            formatter: (val: number) => `${formatNumber(val)} تصادف`,
          },
        },
      };

      return (
        <div style={{ height }}>
          <Chart
            options={options}
            series={[{ name: "تعداد تصادفات", data: values }]}
            type="bar"
            height={height}
          />
        </div>
      );
    }

    // grouped-bar | bar | stacked-bar
    const isPercent = chart.series.some((series) =>
      series.name.includes("درصد"),
    );
    const seriesNames = chart.series.map((series) => series.name);
    const isHoliday = seriesNames.some((name) => name.includes("تعطیل"));
    const isNight = seriesNames.some((name) => name.includes("روشنایی"));
    const isStacked = chart.kind === "stacked-bar" || isHoliday;
    const colors = isHoliday
      ? [chartTheme.danger, chartTheme.success]
      : isNight
        ? [chartTheme.warning, chartTheme.faint]
        : chartTheme.colors;

    const options: ApexOptions = {
      chart: {
        type: "bar",
        height: CHART_HEIGHT,
        stacked: isStacked,
        fontFamily: "inherit",
        foreColor: chartTheme.label,
        background: "transparent",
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
      },
      colors,
      plotOptions: {
        bar: {
          horizontal: false,
          columnWidth: "70%",
          borderRadius: 4,
          borderRadiusApplication: "end",
        },
      },
      dataLabels: { enabled: false },
      xaxis: {
        categories: chart.categories,
        labels: {
          style: { fontSize: "12px", colors: chartTheme.label },
          rotate: chart.categories.length > 12 ? -45 : 0,
          hideOverlappingLabels: true,
        },
        axisBorder: { color: chartTheme.axisLine },
        axisTicks: { color: chartTheme.axisLine },
      },
      yaxis: {
        title: {
          text: isPercent ? "درصد" : "تعداد تصادفات",
          style: {
            fontSize: "14px",
            color: chartTheme.label,
          },
        },
        min: 0,
        max: isPercent ? 100 : undefined,
        labels: {
          style: { colors: chartTheme.label },
          formatter: (val: number) =>
            isPercent
              ? `${formatNumber(Math.round(val))}٪`
              : formatNumber(Math.round(val)),
        },
      },
      grid: {
        borderColor: chartTheme.grid,
        strokeDashArray: 5,
      },
      legend: {
        show: chart.series.length > 1,
        position: "top",
        horizontalAlign: "right",
        labels: { colors: chartTheme.label },
        markers: { size: 4 },
      },
      tooltip: {
        theme: chartTheme.mode,
        shared: true,
        intersect: false,
        y: {
          formatter: (val: number) => {
            if (val === null || val === undefined) return "—";
            return isPercent
              ? `${formatNumber(Number(val.toFixed(1)))}٪`
              : `${formatNumber(val)} تصادف`;
          },
        },
      },
    };

    const series = chart.series.map((seriesItem) => ({
      name: seriesItem.name,
      data: seriesItem.values.map((value) => (value === null ? 0 : value)),
    }));

    return (
      <div style={{ height: CHART_HEIGHT }}>
        <Chart
          options={options}
          series={series}
          type="bar"
          height={CHART_HEIGHT}
        />
      </div>
    );
  };

  return (
    <div className="bg-surface rounded-lg shadow-sm p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-fg mb-2">{title}</h2>
          <p className="text-sm text-fg-muted">{description}</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-fg-muted">
          <ChartTypeIcon kind={chart.kind} />
          <span>{KIND_LABELS[chart.kind]}</span>
        </div>
      </div>

      {/* Summary stats — same boxes as the analytics dashboards */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          {summary.stats.map((stat) => {
            const tone = STAT_BOX[stat.tone];
            return (
              <div key={stat.label} className={`${tone.box} rounded-lg p-4`}>
                <div className="flex items-center gap-2 mb-2">
                  <div className={`w-3 h-3 rounded-full ${tone.dot}`}></div>
                  <h3 className={`text-sm font-medium ${tone.label}`}>
                    {stat.label}
                  </h3>
                </div>
                <p className={`text-2xl font-bold ${tone.value}`}>{stat.value}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Chart */}
      {renderChart()}

      {/* Insights */}
      {summary && (
        <div className="mt-6 pt-6 border-t border-line">
          <h3 className="text-lg font-semibold text-fg mb-3">تحلیل و بینش</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="bg-brand-soft rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <svg
                  className="w-4 h-4 text-brand-fg"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                    clipRule="evenodd"
                  />
                </svg>
                <span className="font-medium text-brand-fg">نکته کلیدی</span>
              </div>
              <p className="text-brand-fg">{summary.keyPoint}</p>
            </div>
            <div className="bg-warning-soft rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <svg
                  className="w-4 h-4 text-warning-fg"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                    clipRule="evenodd"
                  />
                </svg>
                <span className="font-medium text-warning-fg">توصیه ایمنی</span>
              </div>
              <p className="text-warning-fg">{summary.advice}</p>
            </div>
          </div>
        </div>
      )}

      {/* Footer note */}
      <div className="mt-4 text-xs text-fg-muted text-center">
        داده‌ها بر اساس فیلترهای اعمال شده نمایش داده شده‌اند
      </div>
    </div>
  );
}
