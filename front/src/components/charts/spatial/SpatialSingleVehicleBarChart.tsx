"use client";

import React from "react";
import dynamic from "next/dynamic";
import { useChartTheme } from "@/utils/chart-theme";

// Dynamically import ApexCharts to avoid SSR issues
const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

interface SpatialSingleVehicleBarChartProps {
  data: {
    categories: string[];
    series: Array<{
      name: string;
      data: number[];
    }>;
  } | null;
  isLoading: boolean;
}

const SpatialSingleVehicleBarChart: React.FC<SpatialSingleVehicleBarChartProps> = ({
  data,
  isLoading,
}) => {
  const chartTheme = useChartTheme();
  if (isLoading) {
    return (
      <div className="bg-surface rounded-lg shadow-sm p-6">
        <div className="animate-pulse">
          <div className="h-6 bg-surface-sunken rounded w-1/3 mb-4"></div>
          <div className="h-64 bg-surface-sunken rounded"></div>
        </div>
      </div>
    );
  }

  if (!data || !data.categories || !data.series) {
    return (
      <div className="bg-surface rounded-lg shadow-sm p-6">
        <h3 className="text-lg font-semibold text-fg mb-4">
          شمار تصادفات تک وسیله ای به تفکیک نوع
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
    },
    plotOptions: {
      bar: {
        horizontal: false,
        dataLabels: {
          total: {
            enabled: true,
            style: {
              fontSize: "12px",
              fontWeight: 600,
              color: chartTheme.label,
            },
          },
        },
      },
    },
    dataLabels: {
      enabled: false,
    },
    xaxis: {
      categories: data.categories || [],
      labels: {
        style: {
          fontSize: "12px",
          colors: chartTheme.label,
        },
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
        style: {
          fontSize: "12px",
          colors: chartTheme.label,
        },
      },
    },
    legend: {
      position: "top" as const,
      horizontalAlign: "center" as const,
      fontSize: "12px",
      labels: { colors: chartTheme.label },
    },
    fill: {
      opacity: 1,
    },
    colors: [chartTheme.danger, chartTheme.warning, chartTheme.success],
    grid: {
      show: true,
      borderColor: chartTheme.grid,
      strokeDashArray: 0,
      position: "back" as const,
    },
    tooltip: {
      y: {
        formatter: function (val: number) {
          return val + " تصادف";
        },
      },
    },
  };

  return (
    <div className="bg-surface rounded-lg shadow-sm p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-fg">
          شمار تصادفات تک وسیله ای به تفکیک نوع
        </h3>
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

      <div className="mt-4">
        <Chart
          options={chartOptions}
          series={data.series}
          type="bar"
          height={350}
        />
      </div>

      {/* Chart Legend/Info */}
      <div className="mt-4 pt-4 border-t border-line">
        <div className="flex flex-wrap gap-4 text-sm text-fg-muted">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-red-500 rounded-full"></div>
            <span>برخورد وسیله نقلیه با شیء ثابت</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
            <span>واژگونی و سقوط</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-green-500 rounded-full"></div>
            <span>خروج از جاده</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SpatialSingleVehicleBarChart;
