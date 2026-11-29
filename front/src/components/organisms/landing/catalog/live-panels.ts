import type { ApexOptions } from "apexcharts";
import type { ChartTheme } from "@/utils/chart-theme";
import type { CategoryId } from "./catalog-data";
import type { LiveChartType } from "./LiveChart";
import {
  EVENT_SEVERITY_SERIES,
  HOURLY_SERIES,
  MONTHLY_SERIES,
  PROVINCE_SERIES,
  SEVERITY_SERIES,
  eventSeverityOptions,
  hourlyBarOptions,
  monthlyAreaOptions,
  provinceBarOptions,
  severityDonutOptions,
} from "./live-charts";

/**
 * One worked example per category, sitting under that category's card grid.
 *
 * Each carries the same three parts the landing page's chart cards carry: the
 * figure, one sentence of plain reading, and what it lets a reader decide. That
 * is the difference between a catalogue and a screenshot gallery.
 */
export interface LivePanel {
  title: string;
  /** The single thing to look at, so nobody has to hunt for the point. */
  hint: string;
  reading: string;
  actions: string[];
  series: ApexAxisChartSeries | ApexNonAxisChartSeries;
  type: LiveChartType;
  height: number;
  buildOptions: (theme: ChartTheme) => ApexOptions;
}

export const LIVE_PANELS: Record<CategoryId, LivePanel[]> = {
  overall: [
    {
      title: "سهم شدت تصادفات",
      hint: "نگاه کنید به سهم ۷۲ درصدی جرحی در حلقه میانی.",
      reading:
        "۷۲٪ رخدادها جرحی است و فقط ۹٪ خسارتی می‌ماند؛ یعنی بیشتر تصادفاتِ ثبت‌شده به آسیب جانی می‌رسند و پاسخ امدادی باید متناسب با همین ترکیب طراحی شود.",
      actions: [
        "تخصیص آمبولانس بر اساس نسبت فوتی‑جرحی هر محور، نه حجم کل",
        "بازطراحی تقاطع‌هایی که خسارتی‌ها در آن‌ها به فوتی تبدیل می‌شوند",
        "برآورد سالانه هزینه درمان و پزشکی قانونی",
      ],
      series: SEVERITY_SERIES,
      type: "donut",
      height: 260,
      buildOptions: severityDonutOptions,
    },
  ],
  temporal: [
    {
      title: "روند ماهانه شمار تصادفات",
      hint: "قله تیر–مرداد و افت اسفند را کنار هم ببینید.",
      reading:
        "حجم تصادفات در تابستان به اوج می‌رسد و در اسفند به کمترین مقدار سال می‌افتد؛ این نوسان تقریباً هم‌زمان با تغییر حجم سفر و ترافیک اداری است.",
      actions: [
        "افزایش موقت گشت جاده‌ای پیش از ماه‌های اوج",
        "زمان‌بندی نگهداری راه پیش از فصل بارش",
        "اجرای کمپین ایمنی دو هفته پیش از پیک فصلی",
      ],
      series: MONTHLY_SERIES,
      type: "area",
      height: 260,
      buildOptions: monthlyAreaOptions,
    },
    {
      title: "توزیع ساعتی تصادفات",
      hint: "دو ستون نارنجی و قرمز، همان دو پیک رفت‌وآمدند.",
      reading:
        "دو پیک روشن وجود دارد — ۷ تا ۹ صبح و ۱۷ تا ۱۹ عصر — و بازه ۲ تا ۴ بامداد کم‌حجم‌ترین ساعت شبانه‌روز است.",
      actions: [
        "شیفت‌بندی پلیس روی ساعت ۱۸ و ۸",
        "تنظیم هوشمند چراغ راهنمایی در ساعات اوج",
        "هشدار درون‌برنامه‌ای به رانندگان در بازه بحرانی",
      ],
      series: HOURLY_SERIES,
      type: "bar",
      height: 240,
      buildOptions: hourlyBarOptions,
    },
  ],
  spatial: [
    {
      title: "رتبه‌بندی استان‌ها بر اساس شمار تصادفات",
      hint: "فاصله تهران با نفر دوم، از فاصله نفر دوم تا پنجم بیشتر است.",
      reading:
        "تهران با اختلافی چشمگیر در صدر است و اصفهان، خراسان رضوی و فارس در پی آن؛ اما نسبت تصادف به جمعیت، استان‌های کم‌جمعیت‌تری مثل کرمان را پرریسک‌تر نشان می‌دهد.",
      actions: [
        "وزن‌دهی منطقه‌ای در توزیع بودجه ایمنی راه",
        "پروتکل هماهنگی بین‌استانی روی محورهای مشترک",
        "انتقال بهترین شیوه‌ها از استان‌های با روند نزولی",
      ],
      series: PROVINCE_SERIES,
      type: "bar",
      height: 300,
      buildOptions: provinceBarOptions,
    },
  ],
  trend: [
    {
      title: "شدت تصادفات: بازه رویداد در برابر بازه عادی",
      hint: "بنفش بازه رویداد است، خاکستری خط پایه.",
      reading:
        "در بازه تعطیلات سهم فوتی از ۱۹٪ به ۲۴٪ می‌رسد و سهم جرحی پنج واحد پایین می‌آید — یعنی همان حجم، کشنده‌تر می‌شود.",
      actions: [
        "افزایش پوشش امدادی در بازه رویداد، نه فقط حجم گشت",
        "سنجش اثر طرح با همین شاخص، پیش و پس از اجرا",
        "مقایسه چند رویداد برای یافتن الگوی مشترک",
      ],
      series: EVENT_SEVERITY_SERIES,
      type: "bar",
      height: 260,
      buildOptions: eventSeverityOptions,
    },
  ],
};
