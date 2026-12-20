# گزارش ممیزی و آمادگی تحویل

مرجع `Nejat_Freeway_Accident_Demo_V3(1).html` با SHA-256 `9949c63e93cf6d89be43dd6a98a8c040ef697b9c8a888fad0351ebf23984081c`. نسخه بسته از بایت‌های همین مرجع کپی شده است.

| شاخص | تعداد |
| --- | --- |
| source_sha256 | 9949c63e93cf6d89be43dd6a98a8c040ef697b9c8a888fad0351ebf23984081c |
| source_bytes | 533486 |
| source_lines | 4400 |
| views | 10 |
| wizard_steps_accident_min | 7 |
| wizard_steps_accident_max | 8 |
| wizard_steps_damage | 4 |
| dialog_kinds | 7 |
| ui_groups | 16 |
| option_entries | 87 |
| national_letters | 26 |
| plate_types | 6 |
| plate_fields | 16 |
| action_handlers | 47 |
| code_symbols | 267 |
| explicit_branch_lines | 334 |
| control_evidence_lines | 125 |
| validation_warning_evidence_lines | 66 |
| equipment_categories | 16 |
| equipment_components | 88 |
| units | 8 |
| attachment_owners | 7 |
| requirements | 44 |
| stories | 44 |
| rules | 44 |
| designed_tests | 44 |
| requirements_with_some_node_evidence | 34 |
| requirements_without_designed_tests | 0 |
| requirements_without_node_evidence | 10 |
| browser_screenshots | 0 |
| form_field_definitions | 53 |
| tested_template_states | 29 |

تعداد نماها بر پایه view، بدون شمارش مرحله و گفت‌وگو است. رشته‌های کنترل، پیام و شاخه بر پایه خطوط دارای الگوی کد شمارش شده‌اند، پس شمارش معنایی اجزای پویا نیستند. شمارش پیوست بر پایه مالکیت منطقی است و پذیرش هریک در فایل‌های فنی توضیح داده شده است. صفر مورد فاقد آزمون طراحی‌شده فقط برای ردیف‌های شناسایی‌شده صدق می‌کند و گواه پوشش کامل تمامی رفتارهای ممکن نیست.

بسته برای شروع توسعه و پالایش نیازمندی مناسب است. پذیرش بین‌مرورگری و ثبت تصاویر واقعی باز مانده‌اند. تصمیم‌های تولید در [موارد باز](12_Open_Issues.md) آمده‌اند.

## روش و شواهد مستقل ۱٫۱

JS با Acorn تحلیل شد. شاخص شامل 446 گره تعریف تابع، 867 گره شاخه و 18 محل فراخوانی addEventListener است. نگاشت هم‌خط صرفاً دروازه مطالعه است و معادل پوشش معنایی شاخه نیست. 11 مجموعه استخراج‌شده از CSS و داده‌های گزینه، قالب پلاک، تنظیمات، کنترل‌ها، MIME و کاتالوگ با مرجع تطبیق کامل داشتند.

112 شناسه فرزند برای 44 شناسه موجود با حالت مقابل، داده و پذیرش ثبت شد. 32 آزمون Node.js به همان تعداد ردیف فرزند شواهد کامل یا جزئی می‌دهند. 80 سناریوی اتمی در ممیزی مستقل اجرا نشد و 33 سناریوی مرورگر تعریف شد. تعداد اجرای مرورگر و تصاویر واقعی صفر است. نتایج قبلی به‌عنوان سابقه همان نسخه درج شده‌اند.

فرمان‌های تکرار از ریشه پوشه بسته:

```sh
node evidence/V11_Independent_Tests.cjs .
node --expose-internals evidence/V11_Source_Audit.cjs .
```

شاهد قابل پردازش در [نتایج آزمون](evidence/V11_Test_Results.json)، [شاخص شاخه‌ها](evidence/V11_Source_Branch_Index.json) و [آمار](evidence/V11_Audit_Metrics.json) است. تکمیل معنایی ردیف‌های فاقد مرجع مستقیم و پذیرش رسمی اجرایی باز مانده‌اند.
