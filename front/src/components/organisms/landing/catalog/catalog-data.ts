/**
 * The catalogue, as data.
 *
 * Source of truth is `@/utils/chartNavigation` — the same list the app's own
 * navigation renders — so a chart added there shows up here as one more entry,
 * not as a copy that silently drifts. Every `title` below is the `<h1>` of the
 * corresponding page under `app/charts/**`, and every `kind` was read off the
 * ApexCharts component that page renders.
 *
 * No `href`: these pages require a session, so linking a public visitor into a
 * login redirect is worse than not linking at all.
 */

export type ChartKind =
  | "donut"
  | "bars"
  | "hbars"
  | "area"
  | "line"
  | "heatmap"
  | "treemap"
  | "map"
  | "grouped";

export type CategoryId = "overall" | "temporal" | "spatial" | "trend";

export interface CatalogChart {
  /** Page title, verbatim. */
  title: string;
  /** The question a reader brings to this chart, in one line. */
  question: string;
  kind: ChartKind;
  kindLabel: string;
}

export interface CatalogCategory {
  id: CategoryId;
  /** Exactly as the product names it. */
  title: string;
  /** Chip label — the title without the «نمودارهای» prefix. */
  short: string;
  subtitle: string;
  /** ۰۱ … ۰۴ */
  index: string;
  /**
   * A `tint-*` utility. It only sets `--tint`, so every descendant can use
   * `text-tint-fg` / `bg-tint-soft` / `border-tint-border` and stay themed.
   */
  tint: string;
  charts: CatalogChart[];
}

export const CATALOG: CatalogCategory[] = [
  {
    id: "overall",
    title: "نمودارهای دید کلی",
    short: "دید کلی",
    subtitle:
      "تصویر بزرگ: تصادفات ما از چه جنسی‌اند، چه کسی و چه چیزی در آن‌ها نقش دارد.",
    index: "۰۱",
    tint: "tint-blue",
    charts: [
      {
        title: "سهم شدت تصادفات",
        question: "هر تصادف چقدر جدی بوده؟ سهم فوتی، جرحی و خسارتی چقدر است؟",
        kind: "donut",
        kindLabel: "دونات",
      },
      {
        title: "تحلیل ماهانه تعطیلات",
        question: "در ماه‌های تعطیل، حجم و نرخ تصادفات چه تغییری می‌کند؟",
        kind: "bars",
        kindLabel: "ستونی",
      },
      {
        title: "تحلیل ساعتی روز هفته",
        question: "کدام ساعت از کدام روز هفته بیشترین بار حادثه را دارد؟",
        kind: "heatmap",
        kindLabel: "حرارتی",
      },
      {
        title: "تحلیل انواع برخورد",
        question: "برخوردها بیشتر از چه نوعی‌اند: روبه‌رو، جانبی یا واژگونی؟",
        kind: "donut",
        kindLabel: "دونات",
      },
      {
        title: "سهم تصادفات به تفکیک کاربری محل",
        question: "حادثه بیشتر در بافت مسکونی، تجاری یا محور بین‌شهری رخ می‌دهد؟",
        kind: "donut",
        kindLabel: "دونات",
      },
      {
        title: "علل تامه تصادفات",
        question: "کدام علت، بیشترین سهم را در وقوع تصادف دارد؟",
        kind: "treemap",
        kindLabel: "درختی",
      },
      {
        title: "تحلیل عوامل انسانی تصادفات",
        question: "کدام خطای انسانی بیشترین تکرار را دارد؟",
        kind: "treemap",
        kindLabel: "درختی",
      },
      {
        title: "تحلیل عوامل فنی وسایل نقلیه",
        question: "نقص فنی کدام وسیله، بیشتر عامل حادثه بوده است؟",
        kind: "bars",
        kindLabel: "میله‌ای",
      },
      {
        title: "عملکرد شرکت‌های بیمه",
        question: "هر بیمه‌گر چه حجم پرونده‌ای دارد و سهم فوتی‌اش چقدر است؟",
        kind: "bars",
        kindLabel: "میله‌ای",
      },
      {
        title: "تحلیل نقص راه",
        question: "چه سهمی از تصادفات به نقص راه برمی‌گردد و شایع‌ترین نقص چیست؟",
        kind: "bars",
        kindLabel: "میله‌ای",
      },
    ],
  },
  {
    id: "temporal",
    title: "نمودارهای مقایسه زمانی",
    short: "مقایسه زمانی",
    subtitle:
      "یک شاخص را در دو یا چند بازه کنار هم می‌گذاریم تا تغییر، نه عدد، دیده شود.",
    index: "۰۲",
    tint: "tint-cyan",
    charts: [
      {
        title: "مقایسه زمانی شمار تصادفات",
        question: "شمار تصادفات در طول زمان، برای هر استان یا شهر، چگونه تغییر می‌کند؟",
        kind: "area",
        kindLabel: "سطحی",
      },
      {
        title: "سهم تصادفات فوتی از شدید",
        question: "در بازه‌های مختلف، چه سهمی از تصادفات شدید به فوت رسیده است؟",
        kind: "line",
        kindLabel: "خطی",
      },
      {
        title: "مقایسه زمانی تصادفات در شب",
        question: "تصادفات شبانه، بر اساس شرایط روشنایی، در طول زمان چه روندی دارند؟",
        kind: "line",
        kindLabel: "خطی",
      },
      {
        title: "مقایسه زمانی نحوه و نوع برخورد",
        question: "ترکیب انواع برخورد در هر بازه چگونه جابه‌جا می‌شود؟",
        kind: "line",
        kindLabel: "خطی",
      },
      {
        title: "مقایسه زمانی علت تامه تصادفات",
        question: "کدام علت در هر دوره وزن بیشتری گرفته است؟",
        kind: "line",
        kindLabel: "خطی",
      },
      {
        title: "کاربران فاقد گواهینامه",
        question: "سهم رانندگان بدون گواهینامه در طول زمان چه تغییری کرده است؟",
        kind: "line",
        kindLabel: "خطی",
      },
      {
        title: "مقایسه زمانی صدمات و نوع برخورد",
        question: "شدت صدمات و نوع برخورد در هر بازه چه نسبتی با هم دارند؟",
        kind: "line",
        kindLabel: "خطی",
      },
    ],
  },
  {
    id: "spatial",
    title: "نمودارهای مقایسه مکانی",
    short: "مقایسه مکانی",
    subtitle:
      "همان شاخص، روی نقشه و در کنار رتبه‌بندی مناطق — تا بشود گفت «کجا».",
    index: "۰۳",
    tint: "tint-violet",
    charts: [
      {
        title: "مقایسه مکانی سهم شدت تصادفات",
        question: "در کدام منطقه، سهم تصادفات فوتی بالاتر از بقیه است؟",
        kind: "map",
        kindLabel: "نقشه + میله",
      },
      {
        title: "مقایسه مکانی وضعیت روشنایی",
        question: "روشنایی معابر، در کدام مناطق به عامل خطر تبدیل شده است؟",
        kind: "map",
        kindLabel: "نقشه + میله",
      },
      {
        title: "مقایسه مکانی نحوه و نوع برخورد",
        question: "الگوی برخورد در هر منطقه چه تفاوتی با میانگین ملی دارد؟",
        kind: "map",
        kindLabel: "نقشه + میله",
      },
      {
        title: "مقایسه مکانی شاخص ناحیه‌ای ایمنی",
        question: "شاخص ایمنی هر ناحیه، نسبت به سایر نواحی، چه رتبه‌ای دارد؟",
        kind: "map",
        kindLabel: "نقشه + میله",
      },
      {
        title: "مقایسه مکانی تصادفات تک‌وسیله‌ای",
        question: "کدام مناطق بیشتر شاهد واژگونی و برخورد تک‌وسیله‌ای‌اند؟",
        kind: "map",
        kindLabel: "نقشه + میله",
      },
    ],
  },
  {
    id: "trend",
    title: "نمودارهای روند رویداد",
    short: "روند رویداد",
    subtitle:
      "یک رویداد — تعطیلات، طرح، یا حادثه — را با بازه عادی مقایسه می‌کنیم تا اثرش اندازه‌گیری شود.",
    index: "۰۴",
    tint: "tint-amber",
    charts: [
      {
        title: "سهم شدت تصادفات در رویداد",
        question: "یک رویداد، ترکیب شدت تصادفات را چقدر جابه‌جا کرده است؟",
        kind: "grouped",
        kindLabel: "ستونی گروهی",
      },
      {
        title: "روند رویداد نحوه و نوع برخورد",
        question: "ترکیب انواع برخورد در بازه رویداد، در برابر بازه عادی چه تفاوتی دارد؟",
        kind: "grouped",
        kindLabel: "ستونی گروهی",
      },
    ],
  },
];

export const TOTAL_CHARTS = CATALOG.reduce((sum, category) => sum + category.charts.length, 0);

const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"] as const;

/** Persian digits without touching `Intl`, so render is ICU-independent. */
export function toFa(value: number): string {
  return String(value).replace(/\d/g, (digit) => FA_DIGITS[Number(digit)]);
}
