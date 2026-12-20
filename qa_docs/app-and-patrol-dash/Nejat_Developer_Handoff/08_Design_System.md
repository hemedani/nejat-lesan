# دیزاین سیستم استخراج‌شده از HTML

رابط dir=rtl دارد. Estedad از WOFF2 تعبیه‌شده و fallback برابر Tahoma و Arial است. پوسته پلاک و کادر مختصات ترتیب LTR دارند. حروف فارسی در کنترل‌ها و داده عددی لاتین در ذخیره به کار می‌رود. فایل [CSS دقیق](evidence/Reference_Styles.css) قواعد کامل اندازه‌ها، فاصله‌ها، سایه‌ها و breakpointهای ۳۶۰، ۳۹۰ و ۳۴۵ پیکسل را نگه می‌دارد.

- .input و .picker حداقل ارتفاع ۴۴ پیکسل، شعاع ۱۲ پیکسل، حاشیه ۱ پیکسل و اندازه متن .96rem دارند. فوکوس teal و حاشیه خطا #d88b94 است.
- .plate-shell با حاشیه ۱ پیکسل، شعاع ۱۱، فاصله ۴ و padding ۵ ساخته می‌شود. اندازه حروف ‎.96rem و در عرض حداکثر ۳۶۰ برابر ‎.9rem، وزن متن ۴۰۰ و نوار هویتی #174983 است. یک پیام زیر بدنه نمایش داده می‌شود.
- .pills انتخاب تک‌گزینه‌ای را با radio و علامت انتخاب نشان می‌دهد. کارت‌ها و آکاردئون‌ها از .card و accordion و aria-expanded استفاده می‌کنند. در حالت خطا .needs-attention و .error-box استفاده می‌شوند.
- نوار پیشرفت مراحل با وضعیت active و done برای گام معتبر و تکمیل قبلی نمایش داده می‌شود. دکمه Next دارای pending است و همچنان کلیک برای آشکارسازی خطا دارد.
- نقشه Canvas با برچسب، راهنما، پین و کنترل‌های دستی است. پنل فایل‌ها فهرست، نوار پیشرفت، تصویر کوچک و اکشن‌ها دارد. dialog برای مجموعه انتخاب‌گرها و تأییدهای مشترک است.
- CSS Sidebar جداگانه ندارد. فاصله‌ها و رنگ‌های دقیق هر کنترل در فایل CSS پیوست قابل جست‌وجو است.

## متغیرهای دقیق CSS

```css
:root {
  color-scheme: light;
  --canvas: #f6f7f9;
  --white: #fff;
  --text: #18313c;
  --muted: #52666d;
  --soft: #eef2f3;
  --line: #dfe6e7;
  --teal: #118486;
  --teal-dark: #0c6267;
  --teal-line: #b9dfe0;
  --teal-soft: #e6f5f3;
  --error: #9a3040;
  --error-bg: #fff0f1;
  --warn: #6d531b;
  --warn-bg: #fff9eb;
  --warn-line: #eadab3;
  --radius: 16px;
  --app-width: 500px;
  font-family: Estedad, Tahoma, Arial, sans-serif;
  font-size: 15px;
}
```

## آیکون‌ها

`home`، `report`، `file`، `files`، `clipboard`، `bell`، `map`، `more`، `pin`، `pinSolid`، `person`، `people`، `wifi`، `clock`، `calendar`، `shield`، `car`، `sun`، `tool`، `refresh`، `plus`، `plusCircle`، `minus`، `back`، `left`، `right`، `down`، `up`، `check`، `checkCircle`، `cross`، `power`، `logout`، `warning`، `info`، `gps`، `pulse`، `route`، `locate`، `layers`، `compass`، `camera`، `image`، `video`، `trash`، `edit`، `download`، `storage`

## تکمیل ممیزی نسخه ۱٫۱

CSS استخراج‌شده با بلوک style مرجع تطبیق داده شد. بررسی پاسخ‌گویی واقعی در نقاط ۳۴۵، ۳۶۰ و ۳۹۰ پیکسل و اطراف آنها و تصویر حالات پلاک به [آزمون‌های مرورگر](10_Acceptance_Tests.md) ارجاع دارد.
