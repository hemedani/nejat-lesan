import type { ApexOptions } from "apexcharts";
import { baseChartOptions, type ChartTheme } from "@/utils/chart-theme";

/**
 * The five charts the catalogue demonstrates live.
 *
 * One per category (temporal carries two), because a category page with no
 * picture is a table of contents, not a catalogue. Everything else is a card —
 * 24 ApexCharts instances in one modal would defeat the point of the modal
 * being lazily loaded at all.
 *
 * Series are illustrative and the footer says so. Colours are *data* colours
 * from the palette, never chrome: chrome comes from `baseChartOptions`.
 */

export const SEVERITY_SERIES = [12480, 47230, 5640];
export const SEVERITY_LABELS = ["فوتی", "جرحی", "خسارتی"];

export const MONTH_CATEGORIES = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

export const MONTHLY_SERIES = [
  {
    name: "تصادفات فوتی",
    data: [320, 290, 355, 410, 380, 445, 520, 495, 430, 370, 310, 285],
  },
  {
    name: "تصادفات جرحی",
    data: [1850, 1720, 2010, 2340, 2180, 2560, 2890, 2750, 2430, 2100, 1920, 1680],
  },
];

/** Persian hour labels — the rest of the catalogue is Persian-numeral throughout. */
export const HOURLY_CATEGORIES = Array.from({ length: 24 }, (_, hour) =>
  String(hour).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]),
);

export const HOURLY_SERIES = [
  {
    name: "میانگین تصادفات",
    data: [
      18, 12, 8, 6, 9, 14, 28, 65, 78, 55, 42, 48, 62, 58, 45, 52, 74, 95, 88, 72, 60, 48, 35, 25,
    ],
  },
];

export const PROVINCE_CATEGORIES = [
  "تهران",
  "اصفهان",
  "خراسان رضوی",
  "فارس",
  "آذربایجان شرقی",
  "مازندران",
  "گیلان",
  "کرمان",
  "البرز",
  "خوزستان",
];

export const PROVINCE_SERIES = [
  {
    name: "تعداد تصادفات",
    data: [4850, 3920, 3580, 3120, 2870, 2640, 2310, 1980, 1750, 1520],
  },
];

/**
 * Severity share inside an event window versus the same measure outside it.
 * Percentages, so the two series are directly comparable at equal height.
 */
export const EVENT_SEVERITY_SERIES = [
  { name: "بازه رویداد", data: [24, 66, 10] },
  { name: "بازه عادی", data: [19, 72, 9] },
];

function withGrid(theme: ChartTheme): ApexOptions {
  const base = baseChartOptions(theme);
  return {
    ...base,
    grid: {
      ...base.grid,
      xaxis: { lines: { show: true } },
      yaxis: { lines: { show: true } },
    },
    tooltip: {
      ...base.tooltip,
      style: { fontSize: "12px", fontFamily: "vazir-matn, sans-serif" },
    },
  };
}

const axisLabels = (theme: ChartTheme, size: string, color: string = theme.label) => ({
  style: { colors: color, fontFamily: "vazir-matn, sans-serif", fontSize: size },
});

/** overall — severity donut. The centre carries the dominant share, not a total. */
export function severityDonutOptions(theme: ChartTheme): ApexOptions {
  const base = withGrid(theme);
  const total = SEVERITY_SERIES.reduce((sum, value) => sum + value, 0);

  return {
    ...base,
    chart: { ...base.chart, type: "donut" },
    colors: [theme.danger, theme.warning, theme.brand],
    labels: SEVERITY_LABELS,
    legend: {
      position: "bottom",
      fontSize: "12px",
      fontFamily: "vazir-matn, sans-serif",
      labels: { colors: theme.label },
      /**
       * The share lives here rather than on the ring. A ring label is white on
       * whatever the slice is — ~2:1 on amber and on the dark theme's pink —
       * while legend text takes `theme.label` and is legible by construction.
       */
      formatter: (name: string, opts?: { seriesIndex: number }) =>
        `${name} — ${Math.round((SEVERITY_SERIES[opts?.seriesIndex ?? 0] / total) * 100)}٪`,
    },
    plotOptions: {
      pie: {
        donut: {
          size: "66%",
          labels: {
            show: true,
            total: {
              show: true,
              label: "جرحی به فوتی",
              fontSize: "11px",
              fontFamily: "vazir-matn, sans-serif",
              fontWeight: 500,
              color: theme.label,
              formatter: () => "۳٫۸ برابر",
            },
            value: {
              show: true,
              fontSize: "19px",
              fontFamily: "vazir-matn, sans-serif",
              fontWeight: 700,
              color: theme.fg,
            },
          },
        },
      },
    },
    // Shares are printed in the legend (see above); the ring stays clean.
    dataLabels: { enabled: false },
    stroke: { width: 2, colors: [theme.surface] },
  };
}

/** temporal — monthly area. */
export function monthlyAreaOptions(theme: ChartTheme): ApexOptions {
  const base = withGrid(theme);
  return {
    ...base,
    chart: { ...base.chart, type: "area" },
    colors: [theme.danger, theme.brand],
    fill: {
      type: "gradient",
      gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.02, stops: [0, 95] },
    },
    stroke: { curve: "smooth", width: 2 },
    // 24 points, 24 labels: the line already carries the value, and the boxes
    // sat on top of it. The tooltip is the right home for exact numbers.
    dataLabels: { enabled: false },
    xaxis: {
      categories: MONTH_CATEGORIES,
      labels: axisLabels(theme, "10px"),
      axisBorder: { color: theme.axisLine },
      axisTicks: { color: theme.axisLine },
    },
    /**
     * Two series, two magnitudes: injury counts run 1,700–2,900 a month while
     * fatal counts run 285–520. On one axis the fatal line is pinned to the
     * baseline and reads as broken. Each axis is tinted to its own series.
     */
    yaxis: [
      {
        seriesName: "تصادفات فوتی",
        labels: axisLabels(theme, "10px", theme.danger),
        axisBorder: { show: false },
      },
      {
        seriesName: "تصادفات جرحی",
        opposite: true,
        labels: axisLabels(theme, "10px", theme.brand),
        axisBorder: { show: false },
      },
    ],
    legend: {
      position: "top",
      horizontalAlign: "right",
      fontFamily: "vazir-matn, sans-serif",
      fontSize: "12px",
      labels: { colors: theme.label },
    },
    markers: { size: 3, strokeWidth: 0 },
    tooltip: { ...base.tooltip, x: { show: true } },
  };
}

/** temporal — 24 hourly columns, coloured by how far past the danger line they are. */
export function hourlyBarOptions(theme: ChartTheme): ApexOptions {
  const base = withGrid(theme);
  return {
    ...base,
    chart: { ...base.chart, type: "bar" },
    colors: [theme.brand],
    plotOptions: {
      bar: {
        borderRadius: 3,
        columnWidth: "62%",
        colors: {
          ranges: [
            { from: 80, to: 100, color: theme.danger },
            { from: 60, to: 79, color: theme.warning },
            { from: 0, to: 59, color: theme.brand },
          ],
        },
      },
    },
    xaxis: {
      categories: HOURLY_CATEGORIES,
      labels: { ...axisLabels(theme, "9px"), rotate: -45 },
      axisBorder: { color: theme.axisLine },
      axisTicks: { color: theme.axisLine },
    },
    yaxis: { labels: axisLabels(theme, "10px") },
    // 24 columns do not need 24 numbers printed on them.
    dataLabels: { enabled: false },
    legend: { show: false },
  };
}

/**
 * spatial — provinces ranked.
 *
 * Ten categorical hues, literal on purpose: this is *identity*, not chrome, and
 * the eight-token palette would cycle and make two provinces share a colour.
 * Tailwind-500 reads the same on either surface, so it needs no theme axis.
 */
export function provinceBarOptions(theme: ChartTheme): ApexOptions {
  const base = withGrid(theme);
  return {
    ...base,
    chart: { ...base.chart, type: "bar" },
    plotOptions: {
      bar: { horizontal: true, borderRadius: 3, barHeight: "55%", distributed: true },
    },
    colors: [
      "#3b82f6",
      "#6366f1",
      "#8b5cf6",
      "#a855f7",
      "#d946ef",
      "#ec4899",
      "#f43f5e",
      "#ef4444",
      "#f97316",
      "#f59e0b",
    ],
    xaxis: {
      categories: PROVINCE_CATEGORIES,
      labels: axisLabels(theme, "10px"),
      axisBorder: { color: theme.axisLine },
      axisTicks: { color: theme.axisLine },
    },
    yaxis: { labels: axisLabels(theme, "11px") },
    legend: { show: false },
    dataLabels: {
      enabled: true,
      formatter: (value: number) => value.toLocaleString("fa-IR"),
      style: {
        fontSize: "10px",
        fontFamily: "vazir-matn, sans-serif",
        colors: [theme.onFill],
      },
      dropShadow: { enabled: false },
    },
  };
}

/**
 * trend — event window against the ordinary window.
 *
 * Violet is the event under study, slate is the baseline. That reads as
 * "highlight versus reference" in both themes, which is the whole encoding.
 */
export function eventSeverityOptions(theme: ChartTheme): ApexOptions {
  const base = withGrid(theme);
  return {
    ...base,
    chart: { ...base.chart, type: "bar" },
    colors: [theme.colors[4], theme.colors[7]],
    plotOptions: { bar: { borderRadius: 4, columnWidth: "62%" } },
    xaxis: {
      categories: SEVERITY_LABELS,
      labels: axisLabels(theme, "11px"),
      axisBorder: { color: theme.axisLine },
      axisTicks: { color: theme.axisLine },
    },
    yaxis: {
      min: 0,
      max: 80,
      labels: {
        ...axisLabels(theme, "10px"),
        formatter: (value: number) => `${value.toLocaleString("fa-IR")}٪`,
      },
    },
    legend: {
      position: "top",
      horizontalAlign: "right",
      fontFamily: "vazir-matn, sans-serif",
      fontSize: "12px",
      labels: { colors: theme.label },
    },
    dataLabels: {
      enabled: true,
      formatter: (value: number) => `${value.toLocaleString("fa-IR")}٪`,
      style: {
        fontSize: "10px",
        fontFamily: "vazir-matn, sans-serif",
        fontWeight: "600",
        colors: [theme.onFill],
      },
      dropShadow: { enabled: false },
    },
    // ApexCharts defaults `intersect` to `true` for bar charts and throws if
    // `shared` is on at the same time — a shared tooltip needs a hovered column
    // band, not a hovered point.
    tooltip: { ...base.tooltip, shared: true, intersect: false },
  };
}
