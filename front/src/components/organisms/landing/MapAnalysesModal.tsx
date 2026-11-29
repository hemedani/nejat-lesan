"use client";

import React, { useEffect, useRef } from "react";
import { ModalPortal } from "./ModalPortal";
import { AtlasMap, SLICE_TALLY } from "./atlas/AtlasMap";
import { SampleChart } from "./catalog/SampleChart";
import { toFa, type ChartSample } from "./catalog/catalog-data";

/**
 * The map story, told separately from the chart story.
 *
 * The catalogue answers "what can I measure". This answers "what can I *see*",
 * which is a different question with a different vocabulary — basemaps, draw
 * tools, layers, clusters. Folding the two into one modal would have made both
 * lists unreadable.
 *
 * Everything described here is implemented: the five spatial analyses are the
 * pages under `app/charts/spatial/**`, the basemaps are `utils/basemaps.ts`, the
 * draw tools and the heat/dot switch are `components/maps/AccidentMap.tsx`, and
 * the cluster radius is `components/maps/ClusteredAccidentMarkers.tsx`.
 */

interface MapAnalysesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Content
// ─────────────────────────────────────────────────────────────────────────────

const SPATIAL_ANALYSES: ReadonlyArray<{
  title: string;
  description: string;
  reading: string;
  tint: string;
  sample: ChartSample;
}> = [
  {
    title: "سهم شدت تصادفات",
    description: "نقشهٔ مناطق با رنگ‌بندی بر اساس سهم فوتی، در کنار رتبه‌بندی همان مناطق.",
    reading: "منطقه‌ای که تیره‌ترین رنگ را دارد، بالاترین سهم فوتی را هم دارد — رنگ و رتبه یک چیز می‌گویند.",
    tint: "tint-orange",
    sample: {
      kind: "map",
      zones: [
        { label: "منطقه ۳", share: 78 },
        { label: "منطقه ۱", share: 62 },
        { label: "منطقه ۵", share: 55 },
        { label: "منطقه ۲", share: 41 },
        { label: "منطقه ۴", share: 33 },
      ],
    },
  },
  {
    title: "وضعیت روشنایی",
    description: "کدام معابر در تاریکی حادثه می‌سازند؛ سهم رخداد در معابر بدون روشنایی، به تفکیک منطقه.",
    reading: "در حاشیهٔ شهر، سهم تصادفات در معابر بدون روشنایی تا سه برابر مرکز شهر است.",
    tint: "tint-blue",
    sample: {
      kind: "map",
      zones: [
        { label: "منطقه ۴", share: 84 },
        { label: "منطقه ۵", share: 71 },
        { label: "منطقه ۲", share: 48 },
        { label: "منطقه ۳", share: 37 },
        { label: "منطقه ۱", share: 22 },
      ],
    },
  },
  {
    title: "نحوه و نوع برخورد",
    description: "الگوی برخورد هر منطقه در برابر میانگین شهر — روبه‌رو، جانبی، واژگونی.",
    reading: "برخورد جانبی در مرکز و واژگونی در حاشیه غالب است؛ یک شهر، دو الگوی متفاوت.",
    tint: "tint-emerald",
    sample: {
      kind: "map",
      zones: [
        { label: "منطقه ۲", share: 73 },
        { label: "منطقه ۱", share: 66 },
        { label: "منطقه ۵", share: 52 },
        { label: "منطقه ۳", share: 44 },
        { label: "منطقه ۴", share: 31 },
      ],
    },
  },
  {
    title: "شاخص ایمنی",
    description: "فوتی و مصدومان به ازای هر ۱۰۰ هزار نفر — رتبه‌بندی مناطق بر پایهٔ ریسک، نه حجم.",
    reading: "شاخص ایمنی، مناطق کم‌جمعیت با حجم کم را پرخطرتر از مناطق شلوغ نشان می‌دهد.",
    tint: "tint-cyan",
    sample: {
      kind: "map",
      zones: [
        { label: "ناحیه ۷", share: 91 },
        { label: "ناحیه ۴", share: 68 },
        { label: "ناحیه ۲", share: 57 },
        { label: "ناحیه ۶", share: 39 },
        { label: "ناحیه ۱", share: 24 },
      ],
    },
  },
  {
    title: "تصادفات تک‌وسیله‌ای",
    description: "واژگونی، خروج از جاده و برخورد با شیء ثابت — متمرکز بر محورهای بیرون شهر.",
    reading: "تک‌وسیله‌ای‌ها شهری نیستند؛ روی محورهای بیرون شهر و در سرعت بالا رخ می‌دهند.",
    tint: "tint-violet",
    sample: {
      kind: "map",
      zones: [
        { label: "محور شرق", share: 87 },
        { label: "محور جنوب", share: 64 },
        { label: "منطقه ۵", share: 46 },
        { label: "منطقه ۳", share: 35 },
        { label: "منطقه ۱", share: 18 },
      ],
    },
  },
];

const FEATURES: ReadonlyArray<{ icon: string; title: string; description: string; tint: string }> = [
  {
    icon: "M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z",
    title: "سلسله‌مراتب مکانی",
    description:
      "از استان به شهرستان، شهر، منطقهٔ شهرداری و محور مواصلاتی. هر سطح داده را باریک‌تر می‌کند و نقشه با همان سطح بازتر یا بسته‌تر می‌شود.",
    tint: "tint-brand",
  },
  {
    icon: "m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Z",
    title: "ترسیم محدوده روی نقشه",
    description:
      "چندضلعی، مستطیل یا دایره بکشید؛ رخدادهای داخل شکل شمرده می‌شوند، جدول جزئیات همان محدوده باز می‌شود و با Delete حذف می‌شود.",
    tint: "tint-cyan",
  },
  {
    icon: "M15.362 5.214A8.252 8.252 0 0 1 12 21 8.25 8.25 0 0 1 6.038 7.047 8.287 8.287 0 0 0 9 9.601a8.983 8.983 0 0 1 3.361-6.867 8.21 8.21 0 0 0 3 2.48Z",
    title: "نمایش حرارتی",
    description:
      "به‌جای هزار نقطه، چگالی رخداد را ببینید: گرادیان از سرد به گرم، نقاط داغ را بدون شلوغی نشان می‌دهد. با یک کلیک به نمایش نقاط برمی‌گردید.",
    tint: "tint-rose",
  },
  {
    icon: "M18 18.72a9.094 9.094 0 0 0 3.741-.479 3 3 0 0 0-4.682-2.72M18 18.72a3 3 0 0 0 .513-5.962M18 18.72a9.094 9.094 0 0 1-3.741-.479M6 18.72a9.094 9.094 0 0 1-3.741-.479 3 3 0 0 1 4.682-2.72M6 18.72a3 3 0 0 1-.513-5.962M6 18.72a9.094 9.094 0 0 0 3.741-.479M15 6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
    title: "خوشه‌بندی نقاط",
    description:
      "در بزرگ‌نمایی کم، نقاط نزدیک در یک نشانگر تجمیع می‌شوند و با نزدیک شدن از هم باز می‌شوند — نقشه در هر مقیاسی خوانا می‌ماند.",
    tint: "tint-violet",
  },
  {
    icon: "m3.75 6.75 8.25-4.5 8.25 4.5-8.25 4.5-8.25-4.5Zm0 5.25 8.25 4.5 8.25-4.5m-16.5 5.25 8.25 4.5 8.25-4.5",
    title: "سه منبع نقشهٔ پایه",
    description:
      "نقشهٔ استاندارد، نقشهٔ ایران و نقشهٔ نشان. دسترسی به هر منبع در هر شبکه‌ای یکسان نیست، پس انتخاب دست شماست.",
    tint: "tint-amber",
  },
  {
    icon: "M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z",
    title: "لایهٔ مناطق شهری",
    description:
      "مرز مناطق شهرداری به‌صورت چندضلعی رسم می‌شود و نقشه خودکار به همان محدوده بزرگ‌نمایی می‌کند؛ میله‌های کنار نقشه همان مناطق را رتبه‌بندی می‌کنند.",
    tint: "tint-blue",
  },
];

const FILTER_GROUPS: ReadonlyArray<{ title: string; items: string[] }> = [
  {
    title: "زمان",
    items: ["بازهٔ تاریخ شمسی", "از تاریخ", "تا تاریخ"],
  },
  {
    title: "مکان",
    items: ["استان", "شهرستان", "شهر", "منطقه", "محور مواصلاتی"],
  },
  {
    title: "رخداد",
    items: ["نوع تصادف", "نوع برخورد", "شدت", "وضعیت خط‌کشی", "شمارهٔ سری"],
  },
  {
    title: "محیط و راه",
    items: ["وضعیت روشنایی", "وضعیت جوی", "کاربری منطقه", "نوع راه", "وضعیت سطح راه", "شانهٔ راه", "نقایص راه"],
  },
  {
    title: "انسان و وسیله",
    items: ["علل انسانی", "علل وسیله نقلیه", "نوع گواهینامه", "پلاک", "شرکت بیمه", "خسارت"],
  },
];

const STEPS: ReadonlyArray<{ title: string; description: string }> = [
  {
    title: "محدوده را انتخاب کنید",
    description: "با سلسله‌مراتب مناطق یا با کشیدن یک شکل روی نقشه.",
  },
  {
    title: "فیلتر را ببندید",
    description: "بازهٔ زمانی، شدت، روشنایی، نوع برخورد — هرچه می‌خواهید ببینید.",
  },
  {
    title: "لایه را بخوانید",
    description: "حرارتی برای چگالی، نقاط برای جزئیات، رنگ برای شدت رخداد.",
  },
  {
    title: "ثبت کنید و مقایسه کنید",
    description: "نمای فعلی را به‌عنوان تصویر ذخیره کنید و کنار نمای دیگر بگذارید.",
  },
];

const LEGEND = [
  { label: "فوتی", color: "var(--danger)" },
  { label: "جرحی", color: "var(--chart-2)" },
  { label: "خسارتی", color: "var(--chart-4)" },
];

const STATS = [
  { value: toFa(SPATIAL_ANALYSES.length), label: "تحلیل مکانی" },
  { value: toFa(3), label: "منبع نقشه" },
  { value: toFa(2), label: "حالت نمایش" },
  { value: toFa(3), label: "ابزار ترسیم" },
];

// ─────────────────────────────────────────────────────────────────────────────
// Pieces
// ─────────────────────────────────────────────────────────────────────────────

function SectionHeading({
  id,
  index,
  title,
  description,
}: {
  id: string;
  index: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-brand-border bg-brand-soft text-xs font-bold tabular-nums text-brand-fg">
        {index}
      </span>
      <div className="min-w-0">
        <h3 id={id} className="text-base font-bold text-fg">
          {title}
        </h3>
        <p className="mt-1 text-[11px] leading-5 text-fg-muted">{description}</p>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Modal
// ─────────────────────────────────────────────────────────────────────────────

export const MapAnalysesModal: React.FC<MapAnalysesModalProps> = ({ isOpen, onClose }) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    closeRef.current?.focus();
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    scrollRef.current?.scrollTo({ top: 0 });
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="map-atlas-title"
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
                      d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"
                    />
                  </svg>
                </span>
                <div className="min-w-0">
                  <h2 id="map-atlas-title" className="truncate text-base font-bold text-fg sm:text-lg">
                    اطلس مکانی تصادفات
                  </h2>
                  <p className="mt-0.5 text-[11px] text-fg-faint sm:text-xs">
                    هر چیزی که برای دیدن تصادفات روی جغرافیا لازم است — از لایهٔ منطقه تا محدوده‌ای که
                    خودتان می‌کشید.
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

          {/* ── Content ── */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto">
            <div className="space-y-10 p-4 sm:p-7">
              {/* The establishing shot: a symbolic city, not a real one. */}
              <section className="overflow-hidden rounded-3xl border border-line">
                <div className="grid sm:grid-cols-[minmax(0,372px)_1fr]">
                  <div className="relative min-h-[300px] bg-[var(--map-canvas)] sm:min-h-[340px]">
                    <AtlasMap mode="hero" className="absolute inset-0 h-full w-full" />

                    <span className="absolute top-3 start-3 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/85 px-2 py-1 text-[9.5px] font-medium text-fg-muted backdrop-blur">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-danger opacity-60" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-danger" />
                      </span>
                      نمای مکانی
                    </span>
                  </div>

                  <div className="flex flex-col justify-center gap-4 border-line p-4 sm:border-s sm:p-7">
                    <div className="max-w-[46ch] space-y-3">
                      <h3 className="text-[17px] font-bold leading-8 text-fg">
                        شهر، همان‌طور که داده می‌بیند
                      </h3>
                      <p className="text-[11.5px] leading-6 text-fg-muted">
                        هر رخداد یک نقطه است: جایش مختصات ثبت‌شده، رنگش شدت آن و اندازه‌اش هم همان
                        شدت. روی این بوم، لایهٔ مناطق، شبکهٔ معابر و مرز شهر سوار می‌شوند.
                      </p>
                      <ul className="space-y-2">
                        {[
                          "رنگ و اندازه با هم حرف می‌زنند، پس شدت را حتی بدون تفکیک رنگ می‌خوانید.",
                          "لایهٔ مناطق شهرداری روی همان نقطه‌ها می‌نشیند و هر منطقه را رتبه می‌دهد.",
                          "نقشه بلافاصله باز می‌شود؛ هیچ کاشی و کتابخانهٔ نقشه‌ای در انتظار نمی‌ماند.",
                        ].map((line) => (
                          <li
                            key={line}
                            className="flex items-start gap-2 text-[11px] leading-5 text-fg-muted"
                          >
                            <span
                              className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-brand"
                              aria-hidden="true"
                            />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="flex max-w-[46ch] flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-line pt-3">
                      {LEGEND.map((item) => (
                        <span
                          key={item.label}
                          className="flex items-center gap-1.5 text-[10px] text-fg-muted"
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ background: item.color }}
                            aria-hidden="true"
                          />
                          {item.label}
                        </span>
                      ))}
                      <span className="text-[10px] text-fg-faint">
                        — اندازهٔ نقطه هم شدت را نشان می‌دهد.
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* ۰۱ — the five spatial analyses */}
              <section aria-labelledby="map-atlas-analyses">
                <SectionHeading
                  id="map-atlas-analyses"
                  index="۰۱"
                  title="پنج تحلیل مکانی"
                  description="همان شاخص‌های دید کلی، این بار با مختصات: نقشهٔ مناطق در یک سو و رتبه‌بندی همان مناطق در سوی دیگر."
                />
                <ul className="grid gap-2.5 sm:grid-cols-2">
                  {SPATIAL_ANALYSES.map((analysis) => (
                    <li
                      key={analysis.title}
                      className={`${analysis.tint} flex flex-col gap-2.5 rounded-2xl border border-tint-border bg-tint-soft/40 p-3 transition-colors duration-200 hover:bg-tint-soft`}
                    >
                      <div className="flex items-start gap-2">
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-tint-fg" aria-hidden="true" />
                        <div className="min-w-0">
                          <h4 className="text-[13px] font-bold leading-6 text-fg">{analysis.title}</h4>
                          <p className="mt-0.5 text-[10.5px] leading-5 text-fg-muted">
                            {analysis.description}
                          </p>
                        </div>
                      </div>

                      <SampleChart sample={analysis.sample} />

                      <p className="flex items-start gap-1.5 text-[10.5px] leading-5 text-tint-fg">
                        <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-current" aria-hidden="true" />
                        <span>{analysis.reading}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              </section>

              {/* ۰۲ — display features */}
              <section aria-labelledby="map-atlas-features">
                <SectionHeading
                  id="map-atlas-features"
                  index="۰۲"
                  title="امکانات نمایش نقشه"
                  description="شش قابلیتی که نقشه را از یک تصویر به یک ابزار تبدیل می‌کند."
                />
                <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {FEATURES.map((feature) => (
                    <li
                      key={feature.title}
                      className={`${feature.tint} flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3.5 transition-colors duration-200 hover:border-tint-border hover:bg-tint-soft`}
                    >
                      <span className="grid h-8 w-8 place-items-center rounded-lg border border-tint-border bg-tint-soft text-tint-fg">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="h-4 w-4"
                          aria-hidden="true"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d={feature.icon} />
                        </svg>
                      </span>
                      <h4 className="text-[13px] font-semibold leading-6 text-fg">{feature.title}</h4>
                      <p className="text-[10.5px] leading-5 text-fg-muted">{feature.description}</p>
                    </li>
                  ))}
                </ul>

                {/* The legend the map itself draws. */}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-line bg-surface-sunken/50 px-3.5 py-3">
                  <span className="text-[10.5px] font-semibold text-fg">راهنمای شدت روی نقشه:</span>
                  {LEGEND.map((item) => (
                    <span key={item.label} className="flex items-center gap-1.5 text-[10.5px] text-fg-muted">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: item.color }}
                        aria-hidden="true"
                      />
                      {item.label}
                    </span>
                  ))}
                  <span className="text-[10.5px] text-fg-faint">
                    — هر نقطه یک رخداد است و رنگش، شدتش.
                  </span>
                </div>
              </section>

              {/* ۰۳ — filters */}
              <section aria-labelledby="map-atlas-filters">
                <SectionHeading
                  id="map-atlas-filters"
                  index="۰۳"
                  title="برش داده روی نقشه"
                  description="دو راه برای باریک‌کردن داده: یک شکل روی نقشه بکشید، یا از فیلترهای آشنای نمودارها استفاده کنید — هر دو یک لایه را بازمی‌سازند."
                />
                <div className="grid gap-3 lg:grid-cols-[1.12fr_1fr]">
                  {/* The lasso, drawn. Points outside it stay visible but stop counting. */}
                  <div className="relative overflow-hidden rounded-2xl border border-line bg-[var(--map-canvas)]">
                    <AtlasMap mode="slice" className="aspect-[4/3] w-full" />

                    <span className="absolute top-2.5 start-2.5 inline-flex items-center gap-1.5 rounded-full border border-brand-border bg-surface/85 px-2 py-1 text-[9.5px] font-medium text-brand-fg backdrop-blur">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        strokeWidth={2}
                        stroke="currentColor"
                        className="h-3 w-3"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M16.862 4.487 18.549 2.8a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897Z"
                        />
                      </svg>
                      محدودهٔ ترسیم‌شده
                    </span>

                    <div className="absolute inset-x-2.5 bottom-2.5 rounded-xl border border-line bg-surface/95 p-2.5 shadow-lg backdrop-blur">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-xl font-bold leading-none tabular-nums text-fg">
                          {toFa(SLICE_TALLY.total)}
                        </span>
                        <span className="text-[10.5px] text-fg-muted">رخداد داخل محدوده</span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9.5px] text-fg-muted">
                        {[
                          { label: "فوتی", value: SLICE_TALLY.fatal, color: "var(--danger)" },
                          { label: "جرحی", value: SLICE_TALLY.injury, color: "var(--chart-2)" },
                          { label: "خسارتی", value: SLICE_TALLY.damage, color: "var(--chart-4)" },
                        ].map((row) => (
                          <span key={row.label} className="flex items-center gap-1">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ background: row.color }}
                              aria-hidden="true"
                            />
                            {row.label}
                            <span className="font-semibold tabular-nums text-fg">
                              {toFa(row.value)}
                            </span>
                          </span>
                        ))}
                        <span className="text-fg-faint">— بقیه کم‌رنگ، شمرده نمی‌شوند.</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                    {FILTER_GROUPS.map((group) => (
                      <div
                        key={group.title}
                        className="rounded-2xl border border-line bg-surface p-3 transition-colors duration-200 hover:border-line-strong"
                      >
                        <h4 className="mb-2 text-[11px] font-semibold text-fg">{group.title}</h4>
                        <ul className="flex flex-wrap gap-1.5">
                          {group.items.map((item) => (
                            <li
                              key={item}
                              className="rounded-full border border-line bg-surface-sunken/60 px-2 py-1 text-[10px] leading-none text-fg-muted"
                            >
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* ۰۴ — the workflow */}
              <section aria-labelledby="map-atlas-flow">
                <SectionHeading
                  id="map-atlas-flow"
                  index="۰۴"
                  title="از نقشه تا تصمیم"
                  description="چهار گامی که یک تصویر را به یک اقدام تبدیل می‌کند."
                />
                <div className="grid gap-3 lg:grid-cols-[1fr_1.05fr]">
                  <div className="relative overflow-hidden rounded-2xl border border-line bg-[var(--map-canvas)]">
                    <AtlasMap mode="flow" className="aspect-[4/3] w-full" />
                    <div
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-14"
                      style={{
                        backgroundImage: "linear-gradient(to top, var(--map-canvas), transparent)",
                      }}
                    />
                    <span className="absolute inset-x-3 bottom-2.5 text-[9.5px] text-fg-muted">
                      مسیر: از نمای شهر تا تصمیم — چهار گام، یک لایه.
                    </span>
                  </div>

                  <ol className="flex flex-col justify-center gap-2">
                    {STEPS.map((step, index) => (
                      <li
                        key={step.title}
                        className="group flex items-start gap-2.5 rounded-xl border border-line bg-surface p-2.5 transition-colors duration-200 hover:border-brand-border hover:bg-brand-soft/40"
                      >
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-[10px] font-bold tabular-nums text-on-brand">
                          {toFa(index + 1)}
                        </span>
                        <div className="min-w-0">
                          <h4 className="text-[12px] font-semibold leading-6 text-fg">
                            {step.title}
                          </h4>
                          <p className="text-[10.5px] leading-5 text-fg-muted">
                            {step.description}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                <p className="mt-3 rounded-2xl border border-line bg-surface-sunken/50 px-3.5 py-3 text-[10.5px] leading-6 text-fg-muted">
                  <span className="font-semibold text-fg">یک نکتهٔ صادقانه: </span>
                  تحلیل‌های منطقه‌ای فقط رخدادهایی را می‌شمارند که مختصات معتبر دارند و داخل یکی از
                  مناطق تعریف‌شده بیفتند. رخدادی که بیرون از همهٔ مناطق باشد در نقشه دیده می‌شود اما
                  در رتبه‌بندی منطقه‌ها شمرده نمی‌شود — همین باعث می‌شود عدد تحلیل مکانی از عدد نمودار
                  کلی کمتر باشد.
                </p>
              </section>
            </div>
          </div>

          {/* ── Footer ── */}
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-7">
            <p className="text-[10px] leading-5 text-fg-faint sm:text-[11px]">
              نقشه و تحلیل‌ها پس از ورود به داشبورد، با دادهٔ واقعی و فیلترهای سازمان شما باز می‌شوند.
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

export default MapAnalysesModal;
