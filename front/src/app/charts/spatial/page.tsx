"use client";

import React, { useMemo } from "react";
import ChartNavigation from "@/components/navigation/ChartNavigation";
import { getSectionCharts, isChartAccessible } from "@/utils/chartNavigation";
import { useAuth } from "@/context/AuthContext";

const spatialChartMeta: Record<string, { title: string; description: string; icon: React.ReactNode; bgColor: string; borderColor: string; iconBg: string }> = {
  "/charts/spatial/severity-analytics": {
    title: "سهم شدت تصادفات",
    description: "مقایسه مکانی سهم تصادفات بر اساس سطوح شدت در مناطق مختلف",
    icon: (
      <svg className="w-6 h-6 text-tint-fg" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
      </svg>
    ),
    bgColor: "tint-orange bg-tint-soft",
    borderColor: "border-tint-border",
    iconBg: "bg-tint-strong",
  },
  "/charts/spatial/light-analytics": {
    title: "وضعیت روشنایی",
    description: "مقایسه مکانی وضعیت روشنایی در محل تصادفات در مناطق مختلف",
    icon: (
      <svg className="w-6 h-6 text-brand-fg" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
      </svg>
    ),
    bgColor: "bg-brand-soft",
    borderColor: "border-brand-border",
    iconBg: "bg-brand-soft",
  },
  "/charts/spatial/collision-analytics": {
    title: "نحوه و نوع برخورد",
    description: "مقایسه مکانی نحوه و نوع برخورد تصادفات در مناطق مختلف",
    icon: (
      <svg className="w-6 h-6 text-success-fg" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
      </svg>
    ),
    bgColor: "bg-success-soft",
    borderColor: "border-success-border",
    iconBg: "bg-success-soft",
  },
  "/charts/spatial/safety-index": {
    title: "شاخص ایمنی",
    description: "شاخص ایمنی هر منطقه بر پایهٔ فوتی و مصدومان به ازای هر ۱۰۰ هزار نفر جمعیت — رتبه‌بندی مناطق پرخطر",
    icon: (
      <svg className="w-6 h-6 text-tint-fg" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
      </svg>
    ),
    bgColor: "tint-cyan bg-tint-soft",
    borderColor: "border-tint-border",
    iconBg: "bg-tint-strong",
  },
  "/charts/spatial/single-vehicle-analytics": {
    title: "تحلیل تک‌وسیله‌ای",
    description: "مقایسهٔ مکانی تصادفات تک‌وسیله (برخورد با شیء ثابت، واژگونی و سقوط، خروج از جاده) در مناطق مختلف",
    icon: (
      <svg className="w-6 h-6 text-tint-fg" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      </svg>
    ),
    bgColor: "tint-violet bg-tint-soft",
    borderColor: "border-tint-border",
    iconBg: "bg-tint-strong",
  },
};

const spatialInsights = [
  {
    title: "تحلیل منطقه‌ای",
    description: "بررسی توزیع و الگوهای تصادفات در مناطق مختلف شهری",
  },
  {
    title: "شناسایی نقاط پرخطر",
    description: "تعیین مکان‌هایی با بالاترین نرخ تصادف برای اقدامات پیشگیرانه",
  },
  {
    title: "مقایسه شاخص‌ها",
    description: "مقایسه شاخص‌های شدت، روشنایی و نوع برخورد در سراسر شهر",
  },
  {
    title: "تصمیم‌گیری مکان‌محور",
    description: "داده‌های مکانی دقیق برای برنامه‌ریزی و بهبود زیرساخت‌های ترافیکی",
  },
];

const SpatialChartsPage = () => {
  const { userLevel, enterpriseSettings } = useAuth();

  const visibleCharts = useMemo(() => {
    const navCharts = getSectionCharts("spatial");
    return navCharts.filter((navChart) =>
      isChartAccessible(navChart.id, userLevel, enterpriseSettings),
    );
  }, [userLevel, enterpriseSettings]);

  return (
    <div className="min-h-screen bg-canvas">
      <ChartNavigation currentSection="spatial" />

      <div className="flex">
        <div className="flex-1 p-6">
          <div className="mb-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-fg">مقایسه مکانی</h1>
                <p className="text-sm text-fg-muted mt-1">
                  تحلیل جغرافیایی تصادفات و شناسایی الگوهای مکانی
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="tint-purple bg-tint-soft border-tint-border rounded-lg p-6">
              <h3 className="font-medium text-tint-fg mb-4">تحلیل‌های موجود</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleCharts.map((navChart) => {
                  const meta = spatialChartMeta[navChart.href];
                  return (
                    <a
                      key={navChart.id}
                      href={navChart.href}
                      className={`flex items-start gap-3 p-4 rounded-lg border ${meta?.borderColor || "border-line"} ${meta?.bgColor || "bg-canvas"} hover:shadow-md transition-shadow`}
                    >
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${meta?.iconBg || "bg-surface-sunken"}`}>
                        {meta?.icon || (
                          <svg className="w-6 h-6 text-fg-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                          </svg>
                        )}
                      </div>
                      <div>
                        <p className="font-medium text-fg">{navChart.label}</p>
                        {meta?.description && (
                          <p className="text-sm text-fg-muted mt-1">{meta.description}</p>
                        )}
                      </div>
                    </a>
                  );
                })}
              </div>
            </div>

            <div className="bg-surface rounded-lg shadow-sm p-6">
              <h3 className="text-lg font-semibold text-fg mb-4">بینش‌های جغرافیایی</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                {spatialInsights.map((insight) => (
                  <div key={insight.title} className="flex items-start gap-2 p-4 bg-canvas rounded-lg">
                    <svg
                      className="w-4 h-4 text-tint-fg mt-0.5 flex-shrink-0"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path
                        fillRule="evenodd"
                        d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                        clipRule="evenodd"
                      />
                    </svg>
                    <div>
                      <p className="font-medium text-fg">{insight.title}</p>
                      <p className="text-fg-muted">{insight.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SpatialChartsPage;
