# فرهنگ داده نمونه و قواعد فیلد

نمونه‌ها از سازنده‌ها و finalizedRecord تولید شده‌اند. همه فیلدهای شناسه و مقادیر نمونه ساختگی‌اند. کلیدهای عددی پلاک رشته‌اند. طرح زیر قرارداد پایگاه داده عملیاتی نیست.

| مسیر یا خانواده فیلد | نوع و پیش‌فرض | کنترل، اعتبارسنجی و ذخیره |
|---|---|---|
| report_id / report_type / status / revision | رشته / رشته / رشته / عدد؛ شناسه تولیدی، accident/damage، draft، ۰ | سیستمی؛ ثبت نهایی registered و ذخیره revision را افزایش می‌دهد |
| created_at / updated_at / saved_at / officer | زمان ISO / زمان ISO / زمان ISO یا null / رشته | سیستمی؛ مأمور از SETTINGS؛ مقدار saved_at هنگام ثبت نهایی |
| location.latitude / longitude / confirmed_at | دو عدد محدود و زمان ISO | نقطه تأییدشده از نقشه، الزام validateStep(location) |
| location.map_x / map_y / route_name / simulated | دو عدد، رشته، بولی | از مدل شماتیک؛ با اصلاح موقعیت جایگزین |
| location.chainage_m / road_distance_m / outside_route / suggested_direction | دو عدد، بولی، گزینه جهت | حاصل نزدیک‌ترین بخش مسیر، هشدار خارج محدوده |
| location.officer / gps_accuracy_m / gps_updated_at / officer_distance_m | شیء یا null، عدد یا null، زمان یا null، عدد یا null | GPS آزمایشی خاموش یعنی null |
| location.direction / lane | رشته خالی | Radio اجباری، OPTIONS.directions/lanes |
| base.date / base.time | رشته شمسی YYYY/MM/DD و HH:mm، اکنون تهران | انتخاب‌گر، هر دو اجباری، مقدار تأییدشده ذخیره شود |
| base.origin / related_report_id | رشته، خالی در تصادف | کلیدهای سازگاری، کنترل مستقلی در UI فعلی ندارند |
| crash.severity / collision | رشته خالی | Radio اجباری تصادف. ترتیب OPTIONS و قواعد BR-009/010 |
| environment.light / weather | رشته خالی | Radio اجباری تصادف، OPTIONS.lights/weather |
| vehicles[].vehicle_id / report_id / type | رشته تولیدی / مرجع گزارش / رشته خالی | type اجباری، OPTIONS.vehicles |
| vehicles[].plate_type / plate | رشته خالی / شیء خالی | نوع اجباری، طرح هر نوع در PLATE_LAYOUTS، تغییر نوع داده را جایگزین می‌کند |
| vehicles[].cargo / mobility | رشته خالی | بار برای CARGO_VEHICLES، جابه‌جایی همواره اجباری در کارت |
| vehicles[].driver / passengers / attachments | شیء راننده خودکار / آرایه خالی / آرایه خالی | وابسته به وسیله، حذف آبشاری محلی |
| pedestrians[] / driver / passengers[]: person_id, report_id, vehicle_id, kind | رشته، رشته، رشته یا null، driver/passenger/pedestrian | شناسه تولیدی و کلید ارتباط به گزارش/وسیله |
| همان فرد: status / gender / has_documents | سه رشته خالی | status معتبر اجباری؛ gender اختیاری؛ has_documents فقط راننده و الزام شرطی پیوست |
| همان فرد: attachments | آرایه خالی | راننده در حالت yes؛ برای سرنشین/عابر مستندات اختیاری |
| equipment_damaged / damage_origin / damage_stage_initialized | رشته، رشته، بولی | خسارت مستقل yes و منشأ خالی؛ تصادف پاسخ خالی و اجباری؛ پرچم مستقل false تا ورود اول |
| damages[].damage_id / report_id / source | رشته تولیدی / رشته / نوع گزارش | سیستمی |
| damages[].equipment_type_id / equipment_label / custom_label | رشته خالی | انتخاب دسته، برچسب از کاتالوگ، عنوان سفارشی دسته «سایر» در ثبت نهایی |
| damages[].lines / description / related_vehicle_id / attachments | آرایه، رشته، رشته، آرایه؛ خالی | جدول، توضیح اختیاری، ارتباط وسیله پنهان، رسانه کارت |
| lines[].line_id / component_id / component_label / requires_custom_label | رشته، رشته، رشته، بولی | منبع کاتالوگ، ردیف غیرفعال در ذخیره حذف و در بازیابی دوباره ساخته می‌شود |
| lines[].quantity_input / quantity_decimal | رشته خالی / رشته استاندارد در ثبت | مثبت اعشاری، inputmode=decimal؛ پیام «مقدار اعشاری مثبت وارد کنید.» |
| lines[].unit_id / unit_label / custom_unit / custom_label / required_action | رشته | واحد مرجع یا انتخاب سفارشی، برچسب واحد در ثبت، اقدام repair یا replace |
| final.description / final.attachments | رشته خالی / آرایه خالی | توضیح اختیاری، پیوست در خرابی مستقل برای ثبت اجباری |
| attachment_id / owner_id / name / mime_type / local_reference / storage / size | رشته، رشته، رشته، رشته، رشته، رشته، عدد | فایل زیر مالک، بایت در IndexedDB یا localStorage، storage نوع ذخیره |
| step / furthest_step / editing_review | location / ۰ / false | کلید مرحله، بیشترین گام دیده‌شده و ویرایش از بازبینی |
| preferences.offline_checked / location_checked / demo_gps | زمان، زمان، بولی | کلید محلی؛ نبود demo_gps به معنی روشن در شروع نقشه |

## رابطه موجودیت‌ها

```mermaid
erDiagram
  REPORT ||--|| LOCATION : has
  REPORT ||--o{ VEHICLE : includes
  REPORT ||--o{ PEDESTRIAN : includes
  REPORT ||--o{ DAMAGE : includes
  VEHICLE ||--|| DRIVER : creates
  VEHICLE ||--o{ PASSENGER : includes
  VEHICLE ||--|| PLATE : has
  DAMAGE ||--o{ DAMAGE_LINE : contains
  CATALOG_COMPONENT ||--o{ DAMAGE_LINE : defines
  REPORT ||--o{ ATTACHMENT : owns_final
  DAMAGE ||--o{ ATTACHMENT : owns_damage
  VEHICLE ||--o{ ATTACHMENT : owns_vehicle
  DRIVER ||--o{ ATTACHMENT : owns_docs
  PASSENGER ||--o{ ATTACHMENT : owns_person
  PEDESTRIAN ||--o{ ATTACHMENT : owns_person
```

قانون مرجع پلی‌مورفیک owner_id و پیوند به محتوای فایل در [فنی](09_Technical_Requirements.md) آمده است. [تعاریف دقیق گزینه‌ها و پلاک‌ها](14_Exact_UI_Reference.md).

## تکمیل ممیزی نسخه ۱٫۱

نسخه مهاجرت فایل قدیمی می‌تواند نقش داده‌ای صورت‌جلسه را نگه دارد. کنترل نهایی نمونه نقش را نمی‌خواند و فقط تعداد فراداده پیوست را می‌سنجد. REQ-039.03 و REQ-043.02 در [پیوست ۱۹](19_Atomic_Requirements.md) تفاوت بازیابی فراداده و بایت را ثبت می‌کنند.
