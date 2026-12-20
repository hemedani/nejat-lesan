# کاتالوگ تجهیزات راه

نسخه طرح‌واره 1. 16 دسته، 88 جزء و 8 واحد. همه مقادیر با ورودی اعشاری مثبت ثبت می‌شوند. هر ردیف فعال به اقدام «تعمیر» یا «تعویض» نیاز دارد. مقادیر و شناسه‌ها مستقیماً از equipment-catalog استخراج شدند.

| شناسه واحد | عنوان | ترتیب |
| --- | --- | --- |
| item | عدد | 1 |
| branch | شاخه | 2 |
| set | دست | 3 |
| m | متر طول | 4 |
| m2 | مترمربع | 5 |
| m3 | مترمکعب | 6 |
| kg | کیلوگرم | 7 |
| custom | سایر | 8 |

### 1 — گاردریل (`guardrail`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | guardrail.beam | سپری | branch | خیر |
| 2 | guardrail.post | پایه گاردریل | item | خیر |
| 3 | guardrail.block | لقه (ضربه‌گیر) | item | خیر |
| 4 | guardrail.terminal | سرسپری | item | خیر |
| 5 | guardrail.reflector | تودلی گاردریل (شبرنگ) | item | خیر |
| 6 | guardrail.terminal_film | شبرنگ فسفری روی سرسپری | item | خیر |
| 7 | guardrail.base_plate | بیس پلیت | item | خیر |
| 8 | guardrail.bolts | پیچ و مهره | set | خیر |
| 9 | guardrail.other | سایر | انتخاب واحد الزامی | بله |

### 2 — هندریل (حفاظ پل و آبرو) (`handrail`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | handrail.post | پایه هندریل | item | خیر |
| 2 | handrail.pipe | لوله هندریل | m | خیر |
| 3 | handrail.other | سایر | انتخاب واحد الزامی | بله |

### 3 — روسازی آسفالتی (`asphalt`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | asphalt.surface | روسازی آسفالتی | m2 | خیر |

### 4 — شورون (`chevron`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | chevron.post | پایه شورون | item | خیر |
| 2 | chevron.face | صفحه تابلوی شورون | item | خیر |
| 3 | chevron.film | شبرنگ فلورسنت خودچسب | item | خیر |

### 5 — چشم‌گربه‌ای (`road_stud`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | road_stud.stud | چشم‌گربه‌ای | item | خیر |

### 6 — استوانه ایمنی (`bollard`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | bollard.bollard | استوانه ایمنی | item | خیر |

### 7 — گاباریت (`clearance_gantry`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | clearance_gantry.post | پایه گاباریت | item | خیر |
| 2 | clearance_gantry.beam | تیر افقی گاباریت | item | خیر |
| 3 | clearance_gantry.film | شبرنگ فلورسنت خودچسب | m2 | خیر |
| 4 | clearance_gantry.base_plate | بیس پلیت | item | خیر |
| 5 | clearance_gantry.bolts | پیچ و مهره | set | خیر |
| 6 | clearance_gantry.foundation | فونداسیون | item | خیر |
| 7 | clearance_gantry.other | سایر | انتخاب واحد الزامی | بله |

### 8 — تجهیزات روشنایی (`lighting`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | lighting.pole | پایه روشنایی | item | خیر |
| 2 | lighting.arm | دستک پایه روشنایی | item | خیر |
| 3 | lighting.lamp | چراغ روشنایی | item | خیر |
| 4 | lighting.power_cable | کابل برق | m | خیر |
| 5 | lighting.fuse_box | جعبه فیوز پایه روشنایی | item | خیر |
| 6 | lighting.panel | تابلو برق روشنایی | item | خیر |
| 7 | lighting.base_plate | بیس پلیت | item | خیر |
| 8 | lighting.bolts | پیچ و مهره | set | خیر |
| 9 | lighting.foundation | فونداسیون | item | خیر |
| 10 | lighting.other | سایر | انتخاب واحد الزامی | بله |

### 9 — نیوجرسی بتنی (`concrete_barrier`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | concrete_barrier.section | قطعه نیوجرسی بتنی | item | خیر |
| 2 | concrete_barrier.connectors | اتصالات نیوجرسی | item | خیر |
| 3 | concrete_barrier.reflector | شبرنگ نصب‌شده روی نیوجرسی | item | خیر |
| 4 | concrete_barrier.other | سایر | انتخاب واحد الزامی | بله |

### 10 — دوربین (`camera`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | camera.surveillance | دوربین نظارتی | item | خیر |
| 2 | camera.enforcement | دوربین ثبت تخلف | item | خیر |
| 3 | camera.mast | دکل دوربین | item | خیر |
| 4 | camera.arm | دستک دوربین | item | خیر |
| 5 | camera.panel | تابلو برق و تجهیزات کنترلی | item | خیر |
| 6 | camera.power_cable | کابل برق | m | خیر |
| 7 | camera.fiber | کابل فیبر نوری | m | خیر |
| 8 | camera.network | کابل شبکه | m | خیر |
| 9 | camera.antenna | آنتن ارتباطی | item | خیر |
| 10 | camera.base_plate | بیس پلیت | item | خیر |
| 11 | camera.bolts | پیچ و مهره | set | خیر |
| 12 | camera.foundation | فونداسیون | item | خیر |
| 13 | camera.other | سایر | انتخاب واحد الزامی | بله |

### 11 — تابلوی انتظامی (`regulatory_sign`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | regulatory_sign.post | پایه تابلو | item | خیر |
| 2 | regulatory_sign.face | صفحه تابلو | item | خیر |
| 3 | regulatory_sign.film | شبرنگ خودچسب | item | خیر |
| 4 | regulatory_sign.base_plate | بیس پلیت | item | خیر |
| 5 | regulatory_sign.bolts | پیچ و مهره | set | خیر |
| 6 | regulatory_sign.foundation | فونداسیون | item | خیر |
| 7 | regulatory_sign.other | سایر | انتخاب واحد الزامی | بله |

### 12 — تابلوی اخطاری (`warning_sign`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | warning_sign.post | پایه تابلو | item | خیر |
| 2 | warning_sign.face | صفحه تابلو | item | خیر |
| 3 | warning_sign.film | شبرنگ خودچسب | item | خیر |
| 4 | warning_sign.base_plate | بیس پلیت | item | خیر |
| 5 | warning_sign.bolts | پیچ و مهره | set | خیر |
| 6 | warning_sign.foundation | فونداسیون | item | خیر |
| 7 | warning_sign.other | سایر | انتخاب واحد الزامی | بله |

### 13 — تابلوی اخباری (`guide_sign`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | guide_sign.post | پایه تابلو | item | خیر |
| 2 | guide_sign.face | صفحه تابلو | m2 | خیر |
| 3 | guide_sign.film | شبرنگ خودچسب | m2 | خیر |
| 4 | guide_sign.frame | چارچوب و پروفیل پشت تابلو | m | خیر |
| 5 | guide_sign.support | سازه نگهدارنده تابلو (دروازه‌ای یا طره‌ای) | item | خیر |
| 6 | guide_sign.base_plate | بیس پلیت | item | خیر |
| 7 | guide_sign.bolts | پیچ و مهره | set | خیر |
| 8 | guide_sign.foundation | فونداسیون | item | خیر |
| 9 | guide_sign.other | سایر | انتخاب واحد الزامی | بله |

### 14 — تابلوی تبلیغاتی (`billboard`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | billboard.post | پایه تابلو | item | خیر |
| 2 | billboard.face | صفحه تابلو | m2 | خیر |
| 3 | billboard.frame | چارچوب و پروفیل پشت تابلو | m | خیر |
| 4 | billboard.support | سازه نگهدارنده تابلو | item | خیر |
| 5 | billboard.cover | پوشش تبلیغاتی (بنر یا فلکس) | m2 | خیر |
| 6 | billboard.lamp | چراغ روشنایی تابلو | item | خیر |
| 7 | billboard.power_cable | کابل برق | m | خیر |
| 8 | billboard.base_plate | بیس پلیت | item | خیر |
| 9 | billboard.bolts | پیچ و مهره | set | خیر |
| 10 | billboard.foundation | فونداسیون | item | خیر |
| 11 | billboard.other | سایر | انتخاب واحد الزامی | بله |

### 15 — بشکه ماسه‌ای (`sand_barrel`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | sand_barrel.barrel | بشکه ماسه‌ای | item | خیر |

### 16 — سایر (`other`)

| ترتیب | شناسه جزء | عنوان دقیق | واحد مرجع | سفارشی |
| --- | --- | --- | --- | --- |
| 1 | other.other | عنوان تجهیز یا جزء آسیب‌دیده | انتخاب واحد الزامی | بله |

