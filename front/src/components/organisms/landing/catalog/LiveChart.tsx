"use client";

import dynamic from "next/dynamic";
import type { ApexOptions } from "apexcharts";

/**
 * `apexcharts` publishes its series types as ambient globals, while the
 * package's module scope exposes a structurally identical but nominally
 * distinct pair. The project's `react-apexcharts` shim (`src/types`) uses the
 * globals, so this wrapper has to as well — importing them here produces a
 * "not assignable to itself" error.
 */
type Series = ApexAxisChartSeries | ApexNonAxisChartSeries;

/**
 * ApexCharts is ~450 KB of JS and touches `window` on import, so it is split
 * out and only fetched when the catalogue is actually opened. The modal itself
 * is already lazy — this keeps the fetch off the modal's first paint too.
 */
const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

export type LiveChartType = "line" | "area" | "bar" | "pie" | "donut";

interface LiveChartProps {
  options: ApexOptions;
  series: Series;
  type: LiveChartType;
  /** Pixels. ApexCharts accepts "100%" but only if a parent resolves one — a
   *  number here means the chart cannot collapse when the layout changes. */
  height: number;
}

export function LiveChart({ options, series, type, height }: LiveChartProps) {
  return <Chart options={options} series={series} type={type} height={height} />;
}
