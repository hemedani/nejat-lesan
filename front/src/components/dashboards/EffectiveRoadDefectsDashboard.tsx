"use client";

import React from "react";
import dynamic from "next/dynamic";
import { ApexOptions } from "apexcharts";
import { formatNumber } from "@/utils/formatters";
import { excludeUnknown } from "@/utils/chartData";
import { useChartTheme } from "@/utils/chart-theme";

// Dynamic import to avoid SSR issues
const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

// Props interface for the dashboard component
interface RoadDefectsAnalyticsData {
  defectDistribution: {
    withDefect: number;
    withoutDefect: number;
  };
  defectCounts: Array<{
    name: string;
    count: number;
  }>;
}

interface DashboardProps {
  data: RoadDefectsAnalyticsData | null;
  isLoading: boolean;
}

const EffectiveRoadDefectsDashboard: React.FC<DashboardProps> = ({ data, isLoading }) => {
  const chartTheme = useChartTheme();

  // Early return for loading state
  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="bg-surface rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
              <p className="text-fg-muted">در حال بارگذاری اطلاعات...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Early return for no data state
  if (!data) {
    return (
      <div className="space-y-6">
        <div className="bg-surface rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <div className="text-fg-faint mb-4">
                <svg className="w-16 h-16 mx-auto" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M3 4a1 1 0 011-1h12a1 1 0 011 1v2a1 1 0 01-1 1H4a1 1 0 01-1-1V4zM3 10a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H4a1 1 0 01-1-1v-6zM14 9a1 1 0 00-1 1v6a1 1 0 001 1h2a1 1 0 001-1v-6a1 1 0 00-1-1h-2z" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-fg mb-2">هیچ داده‌ای موجود نیست</h3>
              <p className="text-fg-muted">برای مشاهده تحلیل، لطفاً فیلترها را اعمال کنید</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Prepare chart data from props
  const doughnutChartData = {
    series: [data.defectDistribution.withDefect, data.defectDistribution.withoutDefect],
    labels: ["دارای نقص مؤثر راه", "فاقد نقص مؤثر راه"],
  };

  const filteredDefectCounts = excludeUnknown(data.defectCounts);

  // Sort defect counts data: descending order but 'سایر موارد' always last
  const sortedDefectCounts = filteredDefectCounts
    .filter((item) => item.count > 0) // Remove zero values
    .filter((item) => item.name !== "سایر موارد")
    .sort((a, b) => b.count - a.count);

  const otherItem = data.defectCounts.find((item) => item.name === "سایر موارد");
  if (otherItem && otherItem.count > 0) {
    sortedDefectCounts.push(otherItem);
  }

  const barChartData = {
    series: [
      {
        name: "تعداد تصادفات",
        data: sortedDefectCounts.map((item) => item.count),
      },
    ],
    categories: sortedDefectCounts.map((item) => item.name),
  };

  // Doughnut chart options
  const doughnutOptions: ApexOptions = {
    chart: {
      type: "donut",
      height: 350,
      fontFamily: "inherit",
    },
    labels: doughnutChartData.labels,
    series: doughnutChartData.series,
    colors: [chartTheme.danger, chartTheme.success], // Formal red and green
    plotOptions: {
      pie: {
        donut: {
          size: "60%",
          labels: {
            show: true,
            total: {
              show: true,
              label: "کل تصادفات",
              fontSize: "16px",
              fontWeight: 600,
              color: chartTheme.label,
              formatter: () =>
                formatNumber(
                  data.defectDistribution.withDefect + data.defectDistribution.withoutDefect,
                ),
            },
          },
        },
      },
    },
    dataLabels: {
      enabled: true,
      formatter: (val: number) => `${val.toLocaleString("fa-IR", { maximumFractionDigits: 1 })}%`,
      style: {
        fontSize: "14px",
        fontWeight: "bold",
        colors: [chartTheme.onFill],
      },
    },
    legend: {
      position: "bottom",
      fontSize: "14px",
    },
    tooltip: {
      y: {
        formatter: (val: number) => {
          const total = data.defectDistribution.withDefect + data.defectDistribution.withoutDefect;
          const percentage = ((val / total) * 100).toFixed(1);
          return `${formatNumber(val)} تصادف (${Number(percentage).toLocaleString("fa-IR")}%)`;
        },
      },
    },
    responsive: [
      {
        breakpoint: 480,
        options: {
          chart: { width: 300 },
          legend: { position: "bottom" },
        },
      },
    ],
  };

  // Bar chart options
  const barOptions: ApexOptions = {
    chart: {
      type: "bar",
      height: 350,
      toolbar: { show: true, tools: { download: true } },
      fontFamily: "inherit",
    },
    plotOptions: {
      bar: {
        borderRadius: 4,
        columnWidth: "60%",
        dataLabels: {
          position: "top",
        },
      },
    },
    dataLabels: {
      enabled: true,
      offsetY: -20,
      formatter: (val: number) => `${formatNumber(val)}`,
      style: {
        fontSize: "12px",
        fontWeight: "bold",
        colors: [chartTheme.label],
      },
    },
    xaxis: {
      categories: barChartData.categories,
      labels: {
        style: {
          fontSize: "12px",
          colors: chartTheme.label,
        },
        rotate: -45,
      },
      axisBorder: {
        show: false,
      },
      axisTicks: {
        show: false,
      },
    },
    yaxis: {
      title: {
        text: "تعداد تصادفات",
        style: {
          fontSize: "14px",
          fontWeight: 600,
          color: chartTheme.label,
        },
      },
      labels: {
        formatter: (val: number) => formatNumber(val),
        style: {
          fontSize: "12px",
          colors: chartTheme.label,
        },
      },
    },
    colors: [chartTheme.fg], // Formal dark gray
    grid: {
      borderColor: chartTheme.grid,
      strokeDashArray: 0,
      xaxis: {
        lines: { show: false },
      },
    },
    tooltip: {
      y: {
        formatter: (val: number) => `${formatNumber(val)} تصادف`,
      },
    },
  };

  return (
    <div className="space-y-6">
      {/* Dashboard Header */}
      <div className="bg-surface rounded-lg shadow-sm p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-fg mb-2">نقایص مؤثر راه</h2>
            <p className="text-fg-muted">تحلیل نقش نقایص راه در وقوع تصادفات ترافیکی</p>
          </div>
          <div className="bg-brand-soft p-3 rounded-full">
            <svg className="w-8 h-8 text-brand-fg" fill="currentColor" viewBox="0 0 20 20">
              <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Doughnut Chart */}
        <div className="bg-surface rounded-lg shadow-sm p-6">
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-fg mb-2">درصد تصادفات دارای نقص راه</h3>
            <p className="text-sm text-fg-muted">نسبت تصادفات دارای نقص مؤثر راه به کل تصادفات</p>
          </div>
          <Chart
            key={chartTheme.signature}
            options={doughnutOptions}
            series={doughnutChartData.series}
            type="donut"
            height={350}
          />
        </div>

        {/* Bar Chart */}
        <div className="bg-surface rounded-lg shadow-sm p-6">
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-fg mb-2">انواع نقایص مؤثر راه</h3>
            <p className="text-sm text-fg-muted">فراوانی انواع نقایص راه در تصادفات بررسی شده</p>
          </div>
          <Chart options={barOptions} series={barChartData.series} type="bar" height={350} />
        </div>
      </div>

      {/* Summary Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <div className="bg-surface rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-fg-muted">کل تصادفات بررسی شده</p>
              <p className="text-2xl font-bold text-fg">
                {formatNumber(
                  data.defectDistribution.withDefect + data.defectDistribution.withoutDefect,
                )}
              </p>
            </div>
            <div className="bg-surface-sunken p-3 rounded-full">
              <svg className="w-6 h-6 text-fg-muted" fill="currentColor" viewBox="0 0 20 20">
                <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="bg-surface rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-fg-muted">دارای نقص راه</p>
              <p className="text-2xl font-bold text-danger-fg">
                {formatNumber(data.defectDistribution.withDefect)}
              </p>
            </div>
            <div className="bg-danger-soft p-3 rounded-full">
              <svg className="w-6 h-6 text-danger-fg" fill="currentColor" viewBox="0 0 20 20">
                <path d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="bg-surface rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-fg-muted">فاقد نقص راه</p>
              <p className="text-2xl font-bold text-success-fg">
                {formatNumber(data.defectDistribution.withoutDefect)}
              </p>
            </div>
            <div className="bg-success-soft p-3 rounded-full">
              <svg className="w-6 h-6 text-success-fg" fill="currentColor" viewBox="0 0 20 20">
                <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="bg-surface rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-fg-muted">شایع‌ترین نقص</p>
              <p className="text-lg font-bold text-brand-fg">
                {filteredDefectCounts.length > 0 ? filteredDefectCounts[0].name : "نامشخص"}
              </p>
            </div>
            <div className="bg-brand-soft p-3 rounded-full">
              <svg className="w-6 h-6 text-brand-fg" fill="currentColor" viewBox="0 0 20 20">
                <path d="M3 4a1 1 0 011-1h12a1 1 0 011 1v2a1 1 0 01-1 1H4a1 1 0 01-1-1V4zM3 10a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H4a1 1 0 01-1-1v-6zM14 9a1 1 0 00-1 1v6a1 1 0 001 1h2a1 1 0 001-1v-6a1 1 0 00-1-1h-2z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="bg-surface rounded-lg shadow-sm p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-fg-muted">درصد نقص راه</p>
              <p className="text-2xl font-bold text-orange-600">
                {Number(
                  (
                    (data.defectDistribution.withDefect /
                      (data.defectDistribution.withDefect + data.defectDistribution.withoutDefect)) *
                    100
                  ).toFixed(1),
                ).toLocaleString("fa-IR")}
                %
              </p>
            </div>
            <div className="tint-warning bg-tint-strong p-3 rounded-full">
              <svg className="w-6 h-6 text-orange-600" fill="currentColor" viewBox="0 0 20 20">
                <path d="M3 3a1 1 0 000 2v8a2 2 0 002 2h2.586l-1.293 1.293a1 1 0 101.414 1.414L10 15.414l2.293 2.293a1 1 0 001.414-1.414L12.414 15H15a2 2 0 002-2V5a1 1 0 100-2H3zm11.707 4.707a1 1 0 00-1.414-1.414L10 9.586 8.707 8.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EffectiveRoadDefectsDashboard;
