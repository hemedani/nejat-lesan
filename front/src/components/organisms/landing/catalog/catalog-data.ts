/**
 * The catalogue, as data.
 *
 * Source of truth is `@/utils/chartNavigation` — the same list the app's own
 * navigation renders — so a chart added there shows up here as one more entry,
 * not as a copy that silently drifts. Every `title` below is the `<h1>` of the
 * corresponding page under `app/charts/**`.
 *
 * Each entry carries four things, and the order is deliberate:
 *
 *   title     what the page is called
 *   question  the question a reader arrives with
 *   sample    a drawn figure, so nobody has to imagine the shape
 *   insight   one sentence of reading, so nobody has to squint at the figure
 *
 * The sample is *data*, not markup. `kind` tags it, which is also what picks the
 * glyph and the label — so a chart cannot claim to be a donut and draw bars.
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

/** The chip label under each card. One place, so it cannot drift from `kind`. */
export const KIND_LABELS: Record<ChartKind, string> = {
  donut: "دونات",
  bars: "ستونی",
  hbars: "میله‌ای",
  area: "سطحی",
  line: "خطی",
  heatmap: "حرارتی",
  treemap: "درختی",
  map: "نقشه + میله",
  grouped: "ستونی گروهی",
};

/**
 * Semantic colour names instead of CSS values.
 *
 * The renderer maps these onto `--chart-*` / `--danger`, so a sample repaints
 * with the theme and the data file never has to know which theme is active.
 */
export type SampleTone =
  | "brand"
  | "danger"
  | "warn"
  | "success"
  | "info"
  | "violet"
  | "pink"
  | "slate"
  | "orange";

export interface SampleSlice {
  label: string;
  /** 0…100. For a donut the slices sum to 100; for a treemap they need not. */
  share: number;
  tone: SampleTone;
}

export interface SampleSeries {
  name: string;
  values: number[];
  tone: SampleTone;
}

export interface SampleBar {
  label: string;
  /** Pre-formatted for display — Persian digits, no runtime `Intl`. */
  value: string;
  /** 0…100, relative to the largest bar. */
  width: number;
}

export interface SampleZone {
  label: string;
  /** 0…100 — drives both the choropleth fill and the ranking bar. */
  share: number;
}

export type ChartSample =
  | { kind: "donut"; items: SampleSlice[]; center: string; centerLabel: string }
  | { kind: "bars"; values: number[]; labels?: string[]; tone?: SampleTone }
  | { kind: "hbars"; items: SampleBar[] }
  | { kind: "area"; series: SampleSeries[] }
  | { kind: "line"; series: SampleSeries[] }
  | { kind: "heatmap"; matrix: number[][] }
  | { kind: "treemap"; items: SampleSlice[] }
  | { kind: "map"; zones: SampleZone[] }
  | { kind: "grouped"; groups: string[]; series: SampleSeries[] };

export type CategoryId = "overall" | "temporal" | "spatial" | "trend";

export interface CatalogChart {
  /** Page title, verbatim. */
  title: string;
  /** The question a reader brings to this chart, in one line. */
  question: string;
  /** One sentence of reading, so the figure does not have to be decoded alone. */
  insight: string;
  sample: ChartSample;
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

const MONTHS_SHORT = ["فرو", "ارد", "خرد", "تیر", "مرد", "شهر", "مهر", "آبا", "آذر", "دی", "بهم", "اسف"];

/** Weekday × 3-hour intensity, 0…1. Thursday 18–21 is the dark cell. */
const WEEK_MATRIX = [
  [0.05, 0.05, 0.35, 0.3, 0.25, 0.45, 0.6, 0.3],
  [0.05, 0.06, 0.4, 0.3, 0.25, 0.5, 0.65, 0.32],
  [0.04, 0.05, 0.38, 0.28, 0.24, 0.48, 0.62, 0.3],
  [0.05, 0.05, 0.42, 0.3, 0.26, 0.52, 0.68, 0.34],
  [0.06, 0.06, 0.45, 0.32, 0.3, 0.58, 0.75, 0.4],
  [0.08, 0.08, 0.4, 0.35, 0.4, 0.7, 0.95, 0.6],
  [0.1, 0.08, 0.2, 0.25, 0.3, 0.45, 0.55, 0.35],
];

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
        insight:
          "۷۲٪ رخدادها جرحی و تنها ۹٪ خسارتی است؛ یعنی بیشتر آنچه ثبت می‌کنیم به آسیب جانی می‌رسد.",
        sample: {
          kind: "donut",
          items: [
            { label: "جرحی", share: 72, tone: "warn" },
            { label: "فوتی", share: 19, tone: "danger" },
            { label: "خسارتی", share: 9, tone: "brand" },
          ],
          center: "۷۲٪",
          centerLabel: "جرحی",
        },
      },
      {
        title: "تحلیل ماهانه تعطیلات",
        question: "در ماه‌های تعطیل، حجم و نرخ تصادفات چه تغییری می‌کند؟",
        insight:
          "فروردین و اسفند، هم‌زمان با سفرهای نوروزی، بالاترین حجم ماهانه را می‌سازند.",
        sample: {
          kind: "bars",
          values: [92, 61, 58, 66, 71, 64, 57, 55, 59, 62, 68, 84],
          labels: MONTHS_SHORT,
          tone: "brand",
        },
      },
      {
        title: "تحلیل ساعتی روز هفته",
        question: "کدام ساعت از کدام روز هفته بیشترین بار حادثه را دارد؟",
        insight:
          "تیره‌ترین خانه پنجشنبه ۱۸ تا ۲۱ است و جمعه بامداد روشن‌ترین — الگو در همه استان‌ها تکرار می‌شود.",
        sample: { kind: "heatmap", matrix: WEEK_MATRIX },
      },
      {
        title: "تحلیل انواع برخورد",
        question: "برخوردها بیشتر از چه نوعی‌اند: روبه‌رو، جانبی یا واژگونی؟",
        insight:
          "برخورد جانبی و روبه‌رو سه‌چهارم رخدادها را می‌سازند؛ واژگونی کم‌شمار است اما کشنده‌تر.",
        sample: {
          kind: "donut",
          items: [
            { label: "جانبی", share: 41, tone: "info" },
            { label: "روبه‌رو", share: 34, tone: "brand" },
            { label: "واژگونی", share: 15, tone: "danger" },
            { label: "شیء ثابت", share: 10, tone: "warn" },
          ],
          center: "۴۱٪",
          centerLabel: "جانبی",
        },
      },
      {
        title: "سهم تصادفات به تفکیک کاربری محل",
        question: "حادثه بیشتر در بافت مسکونی، تجاری یا محور بین‌شهری رخ می‌دهد؟",
        insight:
          "بافت مسکونی و تجاری روی هم ۷۵٪ رخدادها را می‌سازند؛ محور بین‌شهری کم‌شمار اما پرتلفات‌تر است.",
        sample: {
          kind: "donut",
          items: [
            { label: "مسکونی", share: 44, tone: "brand" },
            { label: "تجاری", share: 31, tone: "info" },
            { label: "بین‌شهری", share: 18, tone: "danger" },
            { label: "صنعتی", share: 7, tone: "slate" },
          ],
          center: "۴۴٪",
          centerLabel: "مسکونی",
        },
      },
      {
        title: "علل تامه تصادفات",
        question: "کدام علت، بیشترین سهم را در وقوع تصادف دارد؟",
        insight:
          "«عدم توجه به جلو» تنها یک علت است، اما بیش از یک‌سوم رخدادها را توضیح می‌دهد.",
        sample: {
          kind: "treemap",
          items: [
            { label: "عدم توجه به جلو", share: 38, tone: "danger" },
            { label: "سرعت غیرمجاز", share: 24, tone: "orange" },
            { label: "انحراف به چپ", share: 17, tone: "warn" },
            { label: "حق تقدم", share: 12, tone: "info" },
            { label: "سایر", share: 9, tone: "slate" },
          ],
        },
      },
      {
        title: "تحلیل عوامل انسانی تصادفات",
        question: "کدام خطای انسانی بیشترین تکرار را دارد؟",
        insight:
          "بی‌احتیاطی و عدم توجه، دو سوم خطاهای انسانی را می‌سازند — همان دو موردی که آموزش روی آن‌ها اثر دارد.",
        sample: {
          kind: "treemap",
          items: [
            { label: "بی‌احتیاطی", share: 41, tone: "danger" },
            { label: "عدم توجه", share: 27, tone: "orange" },
            { label: "خستگی", share: 16, tone: "warn" },
            { label: "دارو", share: 9, tone: "info" },
            { label: "سایر", share: 7, tone: "slate" },
          ],
        },
      },
      {
        title: "تحلیل عوامل فنی وسایل نقلیه",
        question: "نقص فنی کدام وسیله، بیشتر عامل حادثه بوده است؟",
        insight:
          "نقص ترمز و فرمان نیمی از عوامل فنی را می‌سازند و با معاینه فنی دوره‌ای قابل کاهش‌اند.",
        sample: {
          kind: "bars",
          values: [34, 26, 21, 12, 7],
          labels: ["ترمز", "فرمان", "لاستیک", "روشنایی", "سایر"],
          tone: "violet",
        },
      },
      {
        title: "عملکرد سازندگان خودرو",
        question: "کدام سازندهٔ خودرو سهم بیشتری در تصادفات شدید دارد و نرخ فوتی‌اش چقدر است؟",
        insight:
          "پراید و پژو ۲۰۶ با هم بیش از نیمی از تصادفات شدید را می‌سازند — سهم و نرخ فوتی را باید با هم خواند.",
        sample: {
          kind: "bars",
          values: [31, 22, 17, 12, 9],
          labels: ["پراید", "۲۰۶", "سمند", "تیبا", "۴۰۵"],
          tone: "danger",
        },
      },
      {
        title: "تحلیل نقص راه",
        question: "چه سهمی از تصادفات به نقص راه برمی‌گردد و شایع‌ترین نقص چیست؟",
        insight:
          "شانه نامناسب و روشنایی ناکافی شایع‌ترین نقص‌های راه‌اند و هر دو با مداخلهٔ کم‌هزینه اصلاح می‌شوند.",
        sample: {
          kind: "bars",
          values: [29, 24, 19, 16, 12],
          labels: ["شانه", "روشنایی", "خط‌کشی", "روسازی", "سایر"],
          tone: "success",
        },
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
        insight:
          "بازهٔ دوم در کل پایین‌تر است، اما شیب نزولی بازهٔ اول تندتر — دو روند متفاوت زیر یک عدد کل.",
        sample: {
          kind: "area",
          series: [
            { name: "بازه نخست", values: [42, 48, 55, 61, 58, 64], tone: "brand" },
            { name: "بازه دوم", values: [38, 44, 49, 52, 50, 55], tone: "info" },
          ],
        },
      },
      {
        title: "سهم تصادفات فوتی از شدید",
        question: "در بازه‌های مختلف، چه سهمی از تصادفات شدید به فوت رسیده است؟",
        insight:
          "سهم فوتی از تصادفات شدید در شش دورهٔ پیوسته بالا رفته: از ۱۷٪ به ۲۴٪.",
        sample: {
          kind: "line",
          series: [{ name: "سهم فوتی", values: [17, 18, 19, 21, 22, 24], tone: "danger" }],
        },
      },
      {
        title: "مقایسه زمانی تصادفات در شب",
        question: "تصادفات شبانه، بر اساس شرایط روشنایی، در طول زمان چه روندی دارند؟",
        insight:
          "سهم تصادفات شبانه از ۳۰٪ به ۴۱٪ رسیده؛ روشنایی معابر عقب مانده است.",
        sample: {
          kind: "line",
          series: [
            { name: "شب", values: [30, 33, 36, 34, 38, 41], tone: "violet" },
            { name: "روز", values: [70, 67, 64, 66, 62, 59], tone: "warn" },
          ],
        },
      },
      {
        title: "مقایسه زمانی نحوه و نوع برخورد",
        question: "ترکیب انواع برخورد در هر بازه چگونه جابه‌جا می‌شود؟",
        insight:
          "سهم برخورد جانبی بالا رفته و واژگونی تقریباً ثابت مانده — نشانهٔ تغییر الگو در تقاطع‌ها.",
        sample: {
          kind: "line",
          series: [
            { name: "جانبی", values: [38, 40, 41, 44, 46, 47], tone: "info" },
            { name: "روبه‌رو", values: [36, 35, 34, 33, 32, 31], tone: "brand" },
            { name: "واژگونی", values: [15, 15, 16, 15, 15, 14], tone: "danger" },
          ],
        },
      },
      {
        title: "مقایسه زمانی علت تامه تصادفات",
        question: "کدام علت در هر دوره وزن بیشتری گرفته است؟",
        insight:
          "سرعت غیرمجاز وزن بیشتری گرفته، در حالی که «عدم توجه به جلو» روند نزولی دارد.",
        sample: {
          kind: "line",
          series: [
            { name: "سرعت غیرمجاز", values: [18, 20, 22, 25, 27, 29], tone: "orange" },
            { name: "عدم توجه", values: [42, 41, 39, 37, 36, 34], tone: "brand" },
          ],
        },
      },
      {
        title: "کاربران فاقد گواهینامه",
        question: "سهم رانندگان بدون گواهینامه در طول زمان چه تغییری کرده است؟",
        insight:
          "سهم رانندگان بدون گواهینامه از ۱۲٪ به ۷٪ کاهش یافته — اثر مستقیم برخوردهای انتظامی.",
        sample: {
          kind: "line",
          series: [{ name: "بدون گواهینامه", values: [12, 11, 10, 9, 8, 7], tone: "pink" }],
        },
      },
      {
        title: "مقایسه زمانی صدمات و نوع برخورد",
        question: "شدت صدمات و نوع برخورد در هر بازه چه نسبتی با هم دارند؟",
        insight:
          "هرجا سهم برخورد روبه‌رو بالا رفته، شدت صدمات هم بالا رفته — دو شاخص هم‌جهت‌اند.",
        sample: {
          kind: "line",
          series: [
            { name: "شدت صدمات", values: [44, 47, 51, 49, 54, 58], tone: "danger" },
            { name: "برخورد روبه‌رو", values: [36, 38, 41, 40, 43, 46], tone: "brand" },
          ],
        },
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
        insight:
          "منطقهٔ ۳ بالاترین سهم فوتی را دارد و روی نقشه تیره‌ترین رنگ را می‌گیرد.",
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
        title: "مقایسه مکانی وضعیت روشنایی",
        question: "روشنایی معابر، در کدام مناطق به عامل خطر تبدیل شده است؟",
        insight:
          "در مناطق حاشیه‌ای، سهم تصادفات در معابر بدون روشنایی تا سه برابر مرکز شهر است.",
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
        title: "مقایسه مکانی نحوه و نوع برخورد",
        question: "الگوی برخورد در هر منطقه چه تفاوتی با میانگین ملی دارد؟",
        insight:
          "برخورد جانبی در مرکز و واژگونی در حاشیه غالب است — دو الگوی متفاوت در یک شهر.",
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
        title: "مقایسه مکانی شاخص ناحیه‌ای ایمنی",
        question: "شاخص ایمنی هر ناحیه، نسبت به سایر نواحی، چه رتبه‌ای دارد؟",
        insight:
          "شاخص ایمنی بر پایهٔ فوتی و مصدوم به ازای هر ۱۰۰ هزار نفر، مناطق کم‌جمعیت را پرخطرتر نشان می‌دهد.",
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
        title: "مقایسه مکانی تصادفات تک‌وسیله‌ای",
        question: "کدام مناطق بیشتر شاهد واژگونی و برخورد تک‌وسیله‌ای‌اند؟",
        insight:
          "واژگونی و خروج از جاده در محورهای بیرون شهر متمرکز است، نه در بافت شهری.",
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
        insight:
          "در بازهٔ رویداد سهم فوتی پنج واحد بالا می‌رود — همان حجم، کشنده‌تر.",
        sample: {
          kind: "grouped",
          groups: ["فوتی", "جرحی", "خسارتی"],
          series: [
            { name: "بازه رویداد", values: [24, 66, 10], tone: "violet" },
            { name: "بازه عادی", values: [19, 72, 9], tone: "slate" },
          ],
        },
      },
      {
        title: "روند رویداد نحوه و نوع برخورد",
        question: "ترکیب انواع برخورد در بازه رویداد، در برابر بازه عادی چه تفاوتی دارد؟",
        insight:
          "در بازهٔ رویداد سهم برخورد روبه‌رو بالا می‌رود و سهم «سایر» تقریباً حذف می‌شود.",
        sample: {
          kind: "grouped",
          groups: ["روبه‌رو", "جانبی", "واژگونی", "سایر"],
          series: [
            { name: "بازه رویداد", values: [31, 44, 15, 10], tone: "violet" },
            { name: "بازه عادی", values: [27, 41, 13, 19], tone: "slate" },
          ],
        },
      },
    ],
  },
];

export const TOTAL_CHARTS = CATALOG.reduce((sum, category) => sum + category.charts.length, 0);

/** How many distinct figures the catalogue actually draws — 8 of the 9 kinds. */
export const TOTAL_KINDS = new Set(CATALOG.flatMap((category) => category.charts.map((chart) => chart.sample.kind)))
  .size;

const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"] as const;

/** Persian digits without touching `Intl`, so render is ICU-independent. */
export function toFa(value: number): string {
  return String(value).replace(/\d/g, (digit) => FA_DIGITS[Number(digit)]);
}
