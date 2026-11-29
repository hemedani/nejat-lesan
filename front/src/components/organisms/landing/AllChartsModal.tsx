"use client";

import React, { useEffect, useRef, useState } from "react";
import { useChartTheme, type ChartTheme } from "@/utils/chart-theme";
import { ChartGlyph } from "./catalog/ChartGlyph";
import { LiveChart } from "./catalog/LiveChart";
import { SampleChart } from "./catalog/SampleChart";
import {
  CATALOG,
  KIND_LABELS,
  TOTAL_CHARTS,
  TOTAL_KINDS,
  toFa,
  type CatalogCategory,
  type CatalogChart,
  type CategoryId,
} from "./catalog/catalog-data";
import { LIVE_PANELS, type LivePanel } from "./catalog/live-panels";
import { ModalPortal } from "./ModalPortal";

/**
 * The catalogue.
 *
 * The landing page shows six charts with a paragraph each; this is the other
 * half of the story — every chart the product ships, grouped the way the
 * product groups them, so a visitor can see the *breadth* without reading
 * twenty-four essays.
 *
 * Each card carries four things, and the order is the argument:
 * the name → the figure → the question it answers → the sentence that reads the
 * figure for you. A card that only named the chart would be a table of contents;
 * a card that only drew it would be a screenshot gallery.
 *
 * Under each category sits one *interactive* example. Twenty-four ApexCharts
 * instances would ship ~450 KB and stall the modal's first paint, so exactly one
 * per category is real and the rest are drawn from data (`SampleChart`).
 */

interface AllChartsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const FILTERS: ReadonlyArray<{ id: CategoryId | "all"; label: string; count: number }> = [
  { id: "all", label: "همه", count: TOTAL_CHARTS },
  ...CATALOG.map((category) => ({
    id: category.id,
    label: category.short,
    count: category.charts.length,
  })),
];

// ─────────────────────────────────────────────────────────────────────────────
// One chart in the inventory
// ─────────────────────────────────────────────────────────────────────────────

function ChartCard({ chart }: { chart: CatalogChart }) {
  return (
    <li className="group flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-3 transition-colors duration-200 hover:border-tint-border hover:bg-tint-soft">
      <div className="flex items-start gap-2">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-tint-border bg-tint-soft text-tint-fg">
          <ChartGlyph kind={chart.sample.kind} />
        </span>
        <h4 className="min-w-0 flex-1 text-[13px] font-semibold leading-6 text-fg">{chart.title}</h4>
        <span className="mt-0.5 shrink-0 rounded-full border border-line px-1.5 py-0.5 text-[9px] leading-4 text-fg-faint">
          {KIND_LABELS[chart.sample.kind]}
        </span>
      </div>

      <SampleChart sample={chart.sample} />

      <p className="text-[11px] leading-6 text-fg-muted">{chart.question}</p>

      <p className="mt-auto flex items-start gap-1.5 border-t border-line pt-2 text-[10.5px] leading-5 text-tint-fg">
        <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-current" aria-hidden="true" />
        <span>{chart.insight}</span>
      </p>
    </li>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// One worked example
// ─────────────────────────────────────────────────────────────────────────────

function LivePanelCard({ panel, theme }: { panel: LivePanel; theme: ChartTheme }) {
  return (
    <div className="rounded-2xl border border-tint-border bg-surface p-3.5 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-tint-border bg-tint-soft px-2.5 py-1 text-[10px] font-semibold text-tint-fg">
          <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
          نمونه تعاملی
        </span>
        <h4 className="text-sm font-bold text-fg">{panel.title}</h4>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
        <div className="min-w-0 rounded-xl border border-line bg-surface-sunken/40 p-2">
          <LiveChart
            options={panel.buildOptions(theme)}
            series={panel.series}
            type={panel.type}
            height={panel.height}
          />
        </div>

        <div className="min-w-0">
          <p className="text-[11px] font-semibold leading-5 text-tint-fg">{panel.hint}</p>
          <p className="mt-2 text-[11px] leading-6 text-fg-muted">{panel.reading}</p>
          <ul className="mt-3 space-y-1.5">
            {panel.actions.map((action) => (
              <li key={action} className="flex items-start gap-2 text-[11px] leading-5 text-fg-muted">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="mt-0.5 h-3 w-3 shrink-0 text-tint-fg"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// One category
// ─────────────────────────────────────────────────────────────────────────────

function CategorySection({ category, theme }: { category: CatalogCategory; theme: ChartTheme }) {
  const panels = LIVE_PANELS[category.id];

  return (
    <section className={category.tint} aria-labelledby={`catalog-${category.id}`}>
      <div className="mb-4 flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-tint-border bg-tint-soft text-xs font-bold tabular-nums text-tint-fg">
          {category.index}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 id={`catalog-${category.id}`} className="text-base font-bold text-fg">
              {category.title}
            </h3>
            <span className="rounded-full border border-line px-2 py-0.5 text-[10px] tabular-nums text-fg-faint">
              {toFa(category.charts.length)} نمودار
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-5 text-fg-muted">{category.subtitle}</p>
        </div>
      </div>

      <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {category.charts.map((chart) => (
          <ChartCard key={chart.title} chart={chart} />
        ))}
      </ul>

      {panels.length > 0 && (
        <div className="mt-3 space-y-2.5">
          {panels.map((panel) => (
            <LivePanelCard key={panel.title} panel={panel} theme={theme} />
          ))}
        </div>
      )}
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Header stat strip
// ─────────────────────────────────────────────────────────────────────────────

const STATS: ReadonlyArray<{ value: string; label: string }> = [
  { value: toFa(TOTAL_CHARTS), label: "نمودار" },
  { value: toFa(CATALOG.length), label: "دسته" },
  { value: toFa(TOTAL_KINDS), label: "شکل نمودار" },
  { value: toFa(TOTAL_CHARTS), label: "نمونه و توضیح" },
];

// ─────────────────────────────────────────────────────────────────────────────
// Modal
// ─────────────────────────────────────────────────────────────────────────────

export const AllChartsModal: React.FC<AllChartsModalProps> = ({ isOpen, onClose }) => {
  const chartTheme = useChartTheme();
  const scrollRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState<CategoryId | "all">("all");

  // Lock body scroll while the modal is open.
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  // Escape closes; focus moves to the close button so keyboard users land
  // somewhere sensible instead of back at the top of the page behind the modal.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    closeRef.current?.focus();
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  // Switching category should start at the top of the new list, not halfway
  // down the previous one.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [active]);

  if (!isOpen) return null;

  const visible = active === "all" ? CATALOG : CATALOG.filter((entry) => entry.id === active);

  return (
    <ModalPortal>
      <div
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="catalog-title"
        className="fixed inset-0 z-[10000] flex items-center justify-center bg-canvas/80 p-3 backdrop-blur-xl sm:p-4"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl">
          {/* ── Header ── */}
          <header className="shrink-0 border-b border-line px-4 pt-4 sm:px-7">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-brand-border bg-brand-soft text-brand-fg">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={1.5}
                    stroke="currentColor"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z"
                    />
                  </svg>
                </span>
                <div className="min-w-0">
                  <h2 id="catalog-title" className="truncate text-base font-bold text-fg sm:text-lg">
                    کاتالوگ جامع تحلیل‌ها
                  </h2>
                  <p className="mt-0.5 text-[11px] text-fg-faint sm:text-xs">
                    هر نمودار، با یک نمونه و یک جملهٔ خوانش — پیش از آنکه بازش کنید.
                  </p>
                </div>
              </div>

              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                className="group flex shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg sm:text-sm"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                  className="h-4 w-4 transition-transform duration-300 group-hover:rotate-90"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
                <span>بستن</span>
              </button>
            </div>

            {/* Stat strip — the inventory, before the inventory. */}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 pb-3">
              {STATS.map((stat, index) => (
                <React.Fragment key={stat.label}>
                  {index > 0 && <span className="h-3.5 w-px bg-line" aria-hidden="true" />}
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-sm font-bold tabular-nums text-fg">{stat.value}</span>
                    <span className="text-[10.5px] text-fg-faint">{stat.label}</span>
                  </div>
                </React.Fragment>
              ))}
            </div>
          </header>

          {/* ── Category filter ── */}
          <div className="shrink-0 border-b border-line px-3 py-2.5 sm:px-7">
            <div className="flex gap-1.5 overflow-x-auto" role="group" aria-label="دسته‌بندی نمودارها">
              {FILTERS.map((filter) => {
                const isActive = filter.id === active;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActive(filter.id)}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors sm:text-xs ${
                      isActive
                        ? "border-fg bg-fg text-canvas"
                        : "border-line text-fg-muted hover:border-line-strong hover:text-fg"
                    }`}
                  >
                    {filter.label}
                    <span
                      className={`ms-1.5 tabular-nums ${isActive ? "opacity-70" : "text-fg-faint"}`}
                    >
                      {toFa(filter.count)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Content ── */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto">
            <div className="space-y-9 p-4 sm:p-7">
              {visible.map((category) => (
                <CategorySection key={category.id} category={category} theme={chartTheme} />
              ))}
            </div>
          </div>

          {/* ── Footer ── */}
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-7">
            <p className="text-[10px] leading-5 text-fg-faint sm:text-[11px]">
              نمونه‌ها نمایشی‌اند و برای نشان‌دادن شکل هر تحلیل آمده‌اند؛ داده واقعی پس از ورود به
              داشبورد.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-line px-4 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
            >
              بستن پنجره
            </button>
          </footer>
        </div>
      </div>
    </ModalPortal>
  );
};

export default AllChartsModal;
